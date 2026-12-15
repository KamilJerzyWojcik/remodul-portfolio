using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.WorkDocumentation;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersConfirmCoordinatorCroGasCommandHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService,
    OrderWorkDocumentationDocumentStateReader workDocumentationDocumentStateReader,
    IOrderDocumentStorage documentStorage)
{
    private static readonly string ForemanDuringCompletedEventType =
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.DuringCompleted);

    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly OrderWorkDocumentationDocumentStateReader _workDocumentationDocumentStateReader = workDocumentationDocumentStateReader;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;

    public async Task<OrdersUseCaseResult> Confirm(Guid orderId, string quantityKg, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct)
    {
        var normalizedQuantityKg = quantityKg?.Trim() ?? string.Empty;
        var actorFailure = OrdersWorkDocumentationDecisionResults.ToFailure(
            ConfirmWorkDocumentationCroGasUseCase.ValidateActor(actor.Role),
            actor,
            "orders",
            "confirm-cro-gas");
        if (actorFailure is not null)
            return actorFailure;

        var quantityFailure = OrdersWorkDocumentationDecisionResults.ToFailure(
            ConfirmWorkDocumentationCroGasUseCase.ValidateQuantity(normalizedQuantityKg),
            actor,
            "orders",
            "confirm-cro-gas");
        if (quantityFailure is not null)
            return quantityFailure;

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "confirm-cro-gas");

        var sealState = await _workDocumentationDocumentStateReader.GetSealState(order.Id, ct);
        var croGasState = await LoadCroGasState(order.Id, ct);
        var croGasDecision = ConfirmWorkDocumentationCroGasUseCase.Validate(new WorkDocumentationCroGasInput(
            actor.Role,
            normalizedQuantityKg,
            sealState.IsSealed,
            croGasState.Required,
            croGasState.Status));
        var croGasFailure = OrdersWorkDocumentationDecisionResults.ToFailure(
            croGasDecision,
            actor,
            "orders",
            "confirm-cro-gas");
        if (croGasFailure is not null)
            return croGasFailure;

        var nameplateUpload = upload.Files.FirstOrDefault();
        var scaleUpload = upload.Files.Count > 1
            ? upload.Files[1]
            : null;

        var existingNameplate = croGasState.CoordinatorConfirmation?.NameplatePhoto;
        var existingScale = croGasState.CoordinatorConfirmation?.ScaleWithCylinderPhoto;

        CoordinatorCroGasPhotoRecord? savedNameplate;
        CoordinatorCroGasPhotoRecord? savedScale;
        try
        {
            savedNameplate = await SavePhoto(order.Id, "nameplate", nameplateUpload, existingNameplate, ct);
            savedScale = await SavePhoto(order.Id, "scale-with-cylinder", scaleUpload, existingScale, ct);
        }
        catch (CroGasPhotoValidationException ex)
        {
            return Validation(ex.Field, ex.Message);
        }

        if (savedNameplate is null && existingNameplate is null)
            return Conflict("VALIDATION_CRO_GAS_NAMEPLATE_REQUIRED", ("nameplateFile", "Nameplate photo is required."));
        if (savedScale is null && existingScale is null)
            return Conflict("VALIDATION_CRO_GAS_SCALE_REQUIRED", ("scaleWithCylinderFile", "Scale with cylinder photo is required."));

        var confirmedAtUtc = DateTimeOffset.UtcNow;
        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = order.Id,
            OccurredAt = confirmedAtUtc,
            EventType = "CoordinatorCroGasConfirmed",
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                quantityKg = normalizedQuantityKg,
                confirmedAtUtc = confirmedAtUtc.ToString("O"),
                confirmedByUserId = actor.AccountId,
                nameplatePhoto = SerializePhoto(savedNameplate ?? existingNameplate, confirmedAtUtc),
                scaleWithCylinderPhoto = SerializePhoto(savedScale ?? existingScale, confirmedAtUtc),
            }),
        });

        order.UpdatedAt = confirmedAtUtc;
        await _db.SaveChangesAsync(ct);
        return new OrdersUseCaseResult.Success(Results.NoContent());
    }

    private async Task<CroGasState> LoadCroGasState(Guid orderId, CancellationToken ct)
    {
        var coordinatorPayloads = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "CoordinatorDataCollectionUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);
        var required = coordinatorPayloads.Any(payloadJson => OrdersV2PayloadRules.ReadPayloadBool(OrdersV2PayloadRules.ParsePayload(payloadJson), "collectGasForCro"));

        var duringPayloadJson = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == ForemanDuringCompletedEventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .FirstOrDefaultAsync(ct);
        var duringPayload = OrdersV2PayloadRules.ParsePayload(duringPayloadJson);
        var croGasPayload = duringPayload?["croGas"] as JsonObject;
        var quantityKg = OrdersV2PayloadRules.ReadPayloadString(croGasPayload, "quantityKg");

        if (!required)
            return new CroGasState(false, "not_required", quantityKg, null);

        var coordinatorConfirmationPayloadJson = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "CoordinatorCroGasConfirmed")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .FirstOrDefaultAsync(ct);
        var coordinatorConfirmation = OrdersCoordinatorCroGasPayloads.Parse(coordinatorConfirmationPayloadJson);
        if (!string.IsNullOrWhiteSpace(coordinatorConfirmation?.QuantityKg))
            return new CroGasState(true, "confirmed_by_coordinator", coordinatorConfirmation.QuantityKg, coordinatorConfirmation);

        var mode = OrdersV2PayloadRules.ReadPayloadString(croGasPayload, "mode");
        var status = string.Equals(mode, "deferred_to_coordinator", StringComparison.OrdinalIgnoreCase)
            ? "deferred_to_coordinator"
            : !string.IsNullOrWhiteSpace(quantityKg)
                ? "measured"
                : "pending_measurement";

        return new CroGasState(true, status, quantityKg, coordinatorConfirmation);
    }

    private async Task<CoordinatorCroGasPhotoRecord?> SavePhoto(
        Guid orderId,
        string photoKind,
        OrdersDocumentUploadFile? file,
        CoordinatorCroGasPhotoRecord? existingPhoto,
        CancellationToken ct)
    {
        if (file is null || file.Length <= 0)
            return null;

        if (file.Length > OrdersDocumentUploadLimits.MaxFileBytes)
            throw new CroGasPhotoValidationException($"{photoKind}File", $"Maximum size is {OrdersDocumentUploadLimits.MaxFileBytes} bytes.");

        var extension = Path.GetExtension(file.FileName);
        var contentType = file.ContentType?.Trim() ?? string.Empty;
        var isImage = contentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase)
            || extension.Equals(".jpg", StringComparison.OrdinalIgnoreCase)
            || extension.Equals(".jpeg", StringComparison.OrdinalIgnoreCase)
            || extension.Equals(".png", StringComparison.OrdinalIgnoreCase)
            || extension.Equals(".webp", StringComparison.OrdinalIgnoreCase);
        if (!isImage)
            throw new CroGasPhotoValidationException($"{photoKind}File", "Only image files are allowed.");

        var safeFileName = OrdersV2FileStorageRules.BuildTimestampedStorageFileName(file.FileName, $"{photoKind}.jpg");
        var storedPath = _documentStorage.BuildStoredPath(orderId, Path.Combine("coordinator-cro", photoKind), safeFileName);

        if (!string.IsNullOrWhiteSpace(existingPhoto?.StoredPath)
            && !string.Equals(existingPhoto.StoredPath, storedPath, StringComparison.OrdinalIgnoreCase)
            && await _documentStorage.Exists(existingPhoto.StoredPath, ct))
        {
            await _documentStorage.TryDelete(existingPhoto.StoredPath, ct);
        }

        await using (var source = file.OpenReadStream())
        {
            await _documentStorage.Save(storedPath, source, ct);
        }

        return new CoordinatorCroGasPhotoRecord(
            FileName: OrdersV2FileStorageRules.SanitizeDisplayFileName(file.FileName, $"{photoKind}.jpg"),
            StoredPath: storedPath,
            ContentType: string.IsNullOrWhiteSpace(contentType) ? "image/jpeg" : contentType,
            CompletedAtUtc: DateTimeOffset.UtcNow.ToString("O"));
    }

    private static object? SerializePhoto(CoordinatorCroGasPhotoRecord? photo, DateTimeOffset confirmedAtUtc)
        => photo is null
            ? null
            : new
            {
                fileName = photo.FileName,
                storedPath = photo.StoredPath,
                contentType = photo.ContentType,
                completedAtUtc = photo.CompletedAtUtc ?? confirmedAtUtc.ToString("O"),
            };

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.TenantScopeViolation(
            Results.Json(
                new
                {
                    code = "TENANT_SCOPE_VIOLATION",
                    fieldErrors = new[]
                    {
                        new { field = "resource", message = resource },
                        new { field = "action", message = action },
                        new { field = "role", message = actor.RoleWire },
                    },
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult Validation(string field, string message)
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code = "VALIDATION_REQUIRED_FIELD",
                    fieldErrors = new[] { new { field, message } },
                },
                statusCode: StatusCodes.Status400BadRequest));

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));

    private static OrdersUseCaseResult Conflict(string code, params (string Field, string Message)[] fieldErrors)
        => new OrdersUseCaseResult.Conflict(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = fieldErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
                },
                statusCode: StatusCodes.Status409Conflict));

    private sealed record CroGasState(bool Required, string Status, string? QuantityKg, CoordinatorCroGasRecord? CoordinatorConfirmation);
    private sealed class CroGasPhotoValidationException(string field, string message) : Exception(message)
    {
        public string Field { get; } = field;
    }
}
