using Microsoft.Extensions.DependencyInjection;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.TestSupport;
using Remodul.Orders.Application.UseCases.Documents.WorkDocumentationPdf;
using Remodul.Orders.Application.UseCases.ForemanWorkflow;
using Remodul.Orders.Application.UseCases.StageData;
using Remodul.Orders.Infrastructure.Persistence.TestSupport;
using Remodul.Orders.Infrastructure.Time;

namespace Remodul.Orders.Infrastructure.Persistence;

public static class OrdersModuleRegistration
{
    public static IServiceCollection AddOrdersModule(
        this IServiceCollection services,
        bool allowClockOverride,
        bool useLightweightGeneratedWorkDocumentationPdfRenderer)
    {
        services.AddScoped<OrdersActorDirectoryService>();
        services.AddScoped<OrdersCurrentSubcontractorResolverEf>();
        services.AddScoped<OrdersPartnerCommandHandlerEf>();
        services.AddScoped<OrdersWarehousemanCommandHandlerEf>();
        services.AddScoped<OrdersSpecialistCommandHandlerEf>();
        services.AddScoped<OrdersCoordinatorCommandHandlerEf>();
        services.AddScoped<OrdersSubcontractorCommandHandlerEf>();
        services.AddScoped<OrdersWorkerAccountSyncService>();
        services.AddScoped<OrdersWorkerCommandHandlerEf>();
        services.AddScoped<OrdersOwnWorkerCommandHandlerEf>();
        services.AddScoped<OrdersOrderWorkerCommandHandlerEf>();
        services.AddScoped<OrdersCreateOrderCommandHandlerEf>();
        services.AddScoped<OrderStageDataUpdateUseCase>();
        services.AddScoped<IOrderStageDataCommandStore, EfOrderStageDataCommandStore>();
        services.AddScoped<IOrderStageDataNotificationPort, EfOrderStageDataNotificationAdapter>();
        services.AddScoped<OrdersUpdateStageDataCommandHandlerEf>();
        services.AddScoped<OrdersReplaceWarehouseDeliveryObjectsCommandHandlerEf>();
        services.AddScoped<OrdersExceptionDecisionCommandHandlerEf>();
        services.AddScoped<OrdersTransitionStatusCommandHandlerEf>();
        services.AddScoped<OrderActionPushNotifier>();
        services.AddScoped<OrdersUploadTechnicalPdfCommandHandlerEf>();
        services.AddScoped<OrdersAggregatesLocationEvidenceHandlerEf>();
        services.AddScoped<OrdersAdditionalTechnicalAttachmentsHandlerEf>();
        services.AddScoped<OrdersGenerateWorkDocumentationPdfCommandHandlerEf>();
        services.AddScoped<OrdersApproveWorkDocumentationCommandHandlerEf>();
        services.AddScoped<OrdersConfirmCoordinatorCroGasCommandHandlerEf>();
        services.AddScoped<OrderWorkDocumentationDocumentStateReader>();
        services.AddScoped<OrderCroGasCompletionStateReader>();
        services.AddScoped<OrdersWorkDocumentationPdfSourceBuilder>();
        services.AddScoped<WorkDocumentationPdfLayoutPlanner>();
        services.AddScoped<OrdersWorkDocumentationPdfHtmlRenderer>();
        if (useLightweightGeneratedWorkDocumentationPdfRenderer)
            services.AddScoped<IOrdersGeneratedWorkDocumentationPdfRenderer, SimpleOrdersGeneratedWorkDocumentationPdfRenderer>();
        else
            services.AddScoped<IOrdersGeneratedWorkDocumentationPdfRenderer, PlaywrightOrdersGeneratedWorkDocumentationPdfRenderer>();
        services.AddScoped<DuringObjectIdentityReader>();
        services.AddScoped<DuringObjectTopologyReader>();
        services.AddScoped<ForemanDuringMediaReader>();
        services.AddScoped<IOrderForemanHistoryStore, EfForemanHistoryStore>();
        services.AddScoped<IOrderForemanCommandStore, EfOrderForemanCommandStore>();
        services.AddScoped<IOrderForemanMediaReadPort, EfOrderForemanMediaReadPort>();
        services.AddScoped<IOrderForemanDuringTopologyReadPort>(sp => sp.GetRequiredService<DuringObjectTopologyReader>());
        services.AddScoped<IOrderForemanDuringObjectWritePort, EfOrderForemanDuringObjectWritePort>();
        services.AddScoped<IOrderForemanCroGasRequirementReadPort, EfOrderForemanCroGasRequirementReadPort>();
        services.AddScoped<IOrderForemanMediaStorage, OrderForemanMediaStorageAdapter>();
        services.AddScoped<IOrderForemanNotificationPort, EfOrderForemanNotificationAdapter>();
        services.AddScoped<IOrderForemanActionNotificationPort, EfOrderForemanActionNotificationAdapter>();
        services.AddScoped<ForemanIssueUseCases>();
        services.AddScoped<ForemanWorkflowUseCases>();
        services.AddScoped<ForemanMediaInitUseCase>();
        services.AddScoped<ForemanMediaContentUseCase>();
        services.AddScoped<ForemanMediaCompletionUseCase>();
        services.AddScoped<ForemanMediaArchiveUseCase>();
        services.AddScoped<ForemanMediaUseCases>();
        services.AddScoped<ForemanDuringUseCases>();
        services.AddScoped<ForemanCroGasUseCases>();
        services.AddScoped<ForemanAdditionalNoteUseCases>();
        services.AddScoped<ForemanMobileSyncUseCase>();
        services.AddScoped<ForemanMediaPreviewUseCase>();
        services.AddScoped<OrdersGetOrderDocumentsQueryHandlerEf>();
        services.AddScoped<OrdersGetGeneratedWorkDocumentationPdfQueryHandlerEf>();
        services.AddScoped<OrdersDownloadGeneratedWorkDocumentationPdfQueryHandlerEf>();
        services.AddScoped<OrdersDownloadSealedWorkDocumentationPdfQueryHandlerEf>();
        services.AddScoped<OrdersDownloadCoordinatorCroGasPhotoQueryHandlerEf>();
        services.AddScoped<OrdersGetWorkDocumentationApprovalQueryHandlerEf>();
        services.AddScoped<OrdersDownloadTechnicalPdfQueryHandlerEf>();
        services.AddScoped<OrdersReadScopeService>();
        services.AddScoped<ForemanPwaTasksQueryHandlerEf>();
        services.AddScoped<PartnerPwaTasksQueryHandlerEf>();
        services.AddScoped<WarehousemanPwaTasksQueryHandlerEf>();
        services.AddScoped<CoordinatorPwaTasksQueryHandlerEf>();
        services.AddScoped<OrderForemanMediaPreviewQuery>();
        services.AddScoped<OrderForemanWorkflowAttemptProjectionBuilder>();
        services.AddScoped<OrderForemanWorkflowMediaProjectionBuilder>();
        services.AddScoped<OrderForemanWorkflowDuringProjectionBuilder>();
        services.AddScoped<OrderForemanWorkflowCroGasProjectionBuilder>();
        services.AddScoped<IOrdersRealtimeAudienceReadPort, OrdersRealtimeAudienceReadPort>();
        services.AddScoped<IOrderRecipientDirectory, EfOrderRecipientDirectory>();
        services.AddScoped<IOrderAudienceResolver, EfOrderAudienceResolver>();
        services.AddScoped<IOrdersRealtimeEventStore, OrdersRealtimeEventStore>();
        services.AddScoped<OrderWorkDocumentationSnapshotService>();
        services.AddScoped<OrdersRealtimeNotificationFactory>();
        services.AddScoped<OrderStateHistoryEntryReader>();
        services.AddScoped<OrderStateContactProjectionBuilder>();
        services.AddScoped<OrderStateWarehouseDeliveryProjectionBuilder>();
        services.AddScoped<OrderStateWorkDocumentationProjectionBuilder>();
        services.AddScoped<OrderStateProjectionBuilder>();
        services.AddScoped<PartnerForemanContactProjectionBuilder>();
        services.AddScoped<PartnerOrderViewPhotoProjectionBuilder>();
        services.AddScoped<PartnerOrderViewProjectionBuilder>();
        services.AddScoped<OrdersListQueryHandlerEf>();
        services.AddScoped<OrderDetailsQueryHandlerEf>();
        services.AddScoped<WarehousemanObjectDetailsQueryHandlerEf>();
        services.AddScoped<WarehousemanTaskStateReader>();
        services.AddScoped<WarehousemanReceiptGateReader>();
        services.AddScoped<WarehousemanReceiptCommandHandlerEf>();
        services.AddScoped<WarehousemanReceiptQueryHandlerEf>();
        services.AddScoped<OrderHistoryQueryHandlerEf>();
        services.AddScoped<OrderCoordinatorTimelineQueryHandlerEf>();
        services.AddScoped<OrderForemanWorkflowQueryHandlerEf>();
        services.AddScoped<IOrderScopeReader, EfOrderScopeReader>();
        services.AddScoped<IOrdersRealtimePublisher, NoOpOrdersRealtimePublisher>();
        services.AddSingleton<IOrdersRealtimeDispatchSignal, NoOpOrdersRealtimeDispatchSignal>();
        services.AddScoped<IOrdersUnitOfWork, EfOrdersUnitOfWork>();
        services.AddScoped<EfOrdersCommandRuntimeAdapter>();
        services.AddScoped<OrderForemanWorkflowWriteFacade>();
        services.AddScoped<IOrderWritePort>(sp => sp.GetRequiredService<EfOrdersCommandRuntimeAdapter>());
        services.AddScoped<IOrderTransitionPort>(sp => sp.GetRequiredService<EfOrdersCommandRuntimeAdapter>());
        services.AddScoped<IOrderExceptionDecisionPort>(sp => sp.GetRequiredService<EfOrdersCommandRuntimeAdapter>());
        services.AddScoped<IOrderForemanWorkflowWritePort>(sp => sp.GetRequiredService<OrderForemanWorkflowWriteFacade>());
        services.AddScoped<IOrderWarehousemanReceiptWritePort>(sp => sp.GetRequiredService<EfOrdersCommandRuntimeAdapter>());
        services.AddScoped<IOrderAssignmentPort, EfOrderAssignmentAdapter>();
        services.AddScoped<EfWorkDocumentationCommandPort>();
        services.AddScoped<IWorkDocumentationCommandPort>(sp =>
            ActivatorUtilities.CreateInstance<WorkDocumentationRealtimeCommandPortDecorator>(
                sp,
                sp.GetRequiredService<EfWorkDocumentationCommandPort>()));
        services.AddScoped<IWorkDocumentationQueryPort, EfWorkDocumentationQueryPort>();
        services.AddScoped<OrdersGenerateModernizationProtocolPdfCommandHandlerEf>();
        services.AddScoped<OrdersUploadSignedModernizationProtocolCommandHandlerEf>();
        services.AddScoped<OrdersApproveSignedModernizationProtocolCommandHandlerEf>();
        services.AddScoped<OrdersRequestModernizationProtocolRevisionCommandHandlerEf>();
        services.AddScoped<OrdersDownloadModernizationProtocolPdfQueryHandlerEf>();
        services.AddScoped<OrdersModernizationProtocolPdfSourceBuilder>();
        services.AddScoped<OrdersModernizationProtocolPdfHtmlRenderer>();
        services.AddScoped<ModernizationProtocolStateReader>();
        if (useLightweightGeneratedWorkDocumentationPdfRenderer)
            services.AddScoped<IOrdersGeneratedModernizationProtocolPdfRenderer, SimpleOrdersGeneratedModernizationProtocolPdfRenderer>();
        else
            services.AddScoped<IOrdersGeneratedModernizationProtocolPdfRenderer, PlaywrightOrdersGeneratedModernizationProtocolPdfRenderer>();
        services.AddScoped<EfModernizationProtocolCommandPort>();
        services.AddScoped<IModernizationProtocolCommandPort>(sp =>
            ActivatorUtilities.CreateInstance<ModernizationProtocolRealtimeCommandPortDecorator>(
                sp,
                sp.GetRequiredService<EfModernizationProtocolCommandPort>()));
        services.AddScoped<ITechnicalDocumentsCommandPort, EfTechnicalDocumentsCommandPort>();
        services.AddScoped<ITechnicalDocumentsQueryPort, EfTechnicalDocumentsQueryPort>();
        services.AddScoped<IOrderCommandStore, EfOrderCommandStore>();
        services.AddScoped<EfOrdersReadRuntimeAdapter>();
        services.AddScoped<IOrdersListReadPort>(sp => sp.GetRequiredService<EfOrdersReadRuntimeAdapter>());
        services.AddScoped<IOrderDetailsReadPort>(sp => sp.GetRequiredService<EfOrdersReadRuntimeAdapter>());
        services.AddScoped<IOrderHistoryReadPort>(sp => sp.GetRequiredService<EfOrdersReadRuntimeAdapter>());
        services.AddScoped<IOrderCoordinatorTimelineReadPort>(sp => sp.GetRequiredService<EfOrdersReadRuntimeAdapter>());
        services.AddScoped<IOrderWarehouseDeliveryObjectCatalogReadPort, EfOrderWarehouseDeliveryObjectCatalogReadAdapter>();
        services.AddScoped<IOrderForemanWorkflowReadPort>(sp => sp.GetRequiredService<EfOrdersReadRuntimeAdapter>());
        services.AddScoped<IOrderWarehousemanReceiptReadPort>(sp => sp.GetRequiredService<EfOrdersReadRuntimeAdapter>());
        services.AddScoped<EfForemanPwaTasksReadAdapter>();
        services.AddScoped<IOrderForemanPwaTasksReadPort>(sp => sp.GetRequiredService<EfForemanPwaTasksReadAdapter>());
        services.AddScoped<EfPartnerPwaTasksReadAdapter>();
        services.AddScoped<IOrderPartnerPwaTasksReadPort>(sp => sp.GetRequiredService<EfPartnerPwaTasksReadAdapter>());
        services.AddScoped<EfWarehousemanPwaTasksReadAdapter>();
        services.AddScoped<IOrderWarehousemanPwaTasksReadPort>(sp => sp.GetRequiredService<EfWarehousemanPwaTasksReadAdapter>());
        services.AddScoped<EfCoordinatorPwaTasksReadAdapter>();
        services.AddScoped<IOrderCoordinatorPwaTasksReadPort>(sp => sp.GetRequiredService<EfCoordinatorPwaTasksReadAdapter>());
        services.AddScoped<PlanningCalendarScopeQueryBuilder>();
        services.AddScoped<PlanningCalendarRowsReader>();
        services.AddScoped<CoordinatorBoardRowsReader>();
        services.AddScoped<CoordinatorCroBoardRowsReader>();
        services.AddScoped<IOrdersPlanningCalendarReadPort, EfOrdersPlanningCalendarReadAdapter>();
        services.AddScoped<IOrdersPlanningQueryPort, EfOrdersPlanningReadAdapter>();
        services.AddScoped<IOrdersActorsQueryPort, EfOrdersActorsReadAdapter>();
        services.AddScoped<IOrdersActorsCommandPort, EfOrdersActorsWriteAdapter>();
        services.AddScoped<IOrdersWorkforceQueryPort, EfOrdersWorkforceReadAdapter>();
        services.AddScoped<IOrdersWorkforceCommandPort, EfOrdersWorkforceWriteAdapter>();
        services.AddScoped<IOrderReadModelQuery, EfOrderReadModelQuery>();
        services.AddScoped<IOrdersCoreAuthorizationService, EfOrdersActorContextResolver>();
        services.AddScoped<IOrdersCoreHistoryRepository, EfOrderHistoryWriter>();
        if (allowClockOverride)
        {
            services.AddSingleton<IOrdersClock>(sp => sp.GetRequiredService<TestClock>());
            services.AddSingleton<IOrdersClockOverride>(sp => sp.GetRequiredService<TestClock>());
        }
        else
        {
            services.AddSingleton<IOrdersClock>(sp => sp.GetRequiredService<WarsawOrdersClock>());
            services.AddSingleton<IOrdersClockOverride, DisabledOrdersClockOverride>();
        }
        services.AddScoped<IOrdersActorProfileReadPort, EfOrdersActorProfileReadPort>();
        services.AddScoped<IExecutorCompanyReadRepository, EfExecutorCompanyReadRepository>();
        services.AddScoped<IOrderDateAvailabilityAccessRepository, EfOrderDateAvailabilityAccessRepository>();
        return services;
    }

    public static IServiceCollection AddOrdersTestSupport(this IServiceCollection services)
    {
        services.AddScoped<OrdersForemanWorkDocumentationTestScenarioSeeder>();
        services.AddScoped<IOrdersTestSeedPort, OrdersTestSeedPort>();
        return services;
    }
}
