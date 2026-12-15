export const enWorkflowMessages = {
  "workflow": {
    "startWork": {
      "common": {
        "back": "Back"
      },
      "page": {
        "fallbackOrder": "Workflow",
        "eyebrow": "Start work",
        "title": "Start work",
        "description": "Take the three start photos. Saving and sync will finish in the background.",
        "extrasBody": "Add optional shots if you want to show risk, access conditions, or any unusual context.",
        "progressLabel": "Progress",
        "progressReady": "{count}/3 photos ready",
        "start": "Start",
        "addPhoto": "Add photo",
        "extraPhotos": "Extra photos",
        "extraPhotosOptional": "Extra photos (optional)",
        "extraPhoto": "Extra photo",
        "extraPhotoNumber": "Extra photo {index}",
        "requiredPhotos": "Required photos",
        "requiredProgress": "{completed} of {total} photos ready",
        "requiredBody": "Take these three photos in order. Ready photos can still be replaced later.",
        "extrasBusinessBody": "Add them only when you need to show risk, access, or unusual site context.",
        "addExtraPhoto": "Add extra photo",
        "extraCountLabel": "{count} extra photos",
        "openPhotoHint": "Tap to preview or replace this photo.",
        "submitting": "Preparing…",
        "needsFix": "Needs correction",
        "hero": {
          "eyebrow": "Next step",
          "nextTitle": "Take this photo now",
          "submitTitle": "Required photos are ready",
          "submitBody": "Send the package for approval",
          "submitHelper": "You can still add extra photos or send the full package now.",
          "waitingTitle": "Waiting for a decision",
          "waitingBody": "The Start work package has been sent. Waiting for approval.",
          "approvedTitle": "Start work approved",
          "approvedBody": "This stage is closed. You can move on."
        },
        "checklist": {
          "done": "Done",
          "current": "Now",
          "pending": "To do"
        },
        "sync": {
          "syncing": "Uploading",
          "synced": "On server",
          "error": "Error",
          "local": "On device"
        },
        "locked": {
          "approved": "This photo belongs to an approved step.",
          "waiting": "This photo is waiting for a decision.",
          "preparing": "This photo is being prepared for submission."
        },
        "slots": {
          "worksite": {
            "label": "Worksite",
            "helper": "Show the work area and starting conditions."
          },
          "mainElement": {
            "label": "Main element",
            "helper": "Show what will be dismantled."
          },
          "surroundings": {
            "label": "Surroundings / access",
            "helper": "Show the access path and nearby surroundings."
          }
        }
      },
      "presentation": {
        "waiting": {
          "label": "Waiting for approval",
          "helper": "Photos sent. We will let you know when you can continue."
        },
        "sync": {
          "submitError": "Could not send photos",
          "startQueued": "Will send when the internet returns",
          "startSyncing": "Preparing start",
          "submitReadyOnline": "Photos are ready. Finalizing upload in the background",
          "submitReadyOffline": "Photos are ready. We will send them when the internet returns",
          "photosSending": "Sending photos in the background",
          "photosSavedOnline": "Photos saved on the phone. We will send them in the background",
          "photosSavedOffline": "Some photos are waiting to be sent",
          "packageFailed": "Could not send the package. Try again."
        },
        "card": {
          "eyebrow": "Work progress",
          "stepMeta": {
            "done": "Done",
            "waiting": "Waiting",
            "locked": "Locked",
            "current": "Now"
          }
        },
        "status": {
          "activeWork": "Work in progress",
          "loading": "Loading workflow"
        },
        "helper": {
          "loading": "We are loading the current work state for this order.",
          "during": "Complete objects and CRO. Once the list is ready, you can continue.",
          "approvedStart": "You can continue to the next stage.",
          "draft": "Take 3 start photos and send them for approval.",
          "correction": "The photos were rejected. Correct the package and send it again."
        },
        "action": {
          "loading": "Loading",
          "takePhoto": "Take photo",
          "next": "Next",
          "submit": "Send for approval",
          "preparingSubmit": "Preparing upload",
          "retry": "Try again",
          "approved": "Start work approved",
          "continue": "Continue",
          "start": "Start",
          "correct": "Correct"
        },
        "progress": {
          "stepTwoOfThree": "Step 2 of 3",
          "photosReady": "{completed}/{total} photos ready"
        },
        "steps": {
          "k1": "Start work",
          "k2": "Demolition",
          "k3": "After demolition"
        }
      },
      "capture": {
        "badge": "Camera",
        "readyTitle": "Take or add a photo",
        "readyBody": "We will try the in-app camera first. If that does not work, use the system camera or choose a photo from the phone.",
        "takePhoto": "Take photo",
        "useSystemCamera": "Take or add a photo",
        "livePreviewUnavailable": "Camera preview is not available in this browser. You can use the system camera or choose a photo from the phone.",
        "missingTitle": "We could not find an active photo draft",
        "missingBody": "Go back to step 1 and start the camera again."
      },
      "review": {
        "badge": "Photo",
        "title": "Choose tags",
        "body": "Add the main tag and any optional details before saving this photo into the Start work package.",
        "previewAlt": "Photo preview",
        "previewMissing": "No photo preview",
        "recoveringTitle": "Restoring your last photo",
        "recoveringBody": "One moment. We are restoring the draft or the handoff to the next capture.",
        "missingTitle": "We could not find a photo to edit",
        "missingBody": "Go back to step 1 and select the photo again.",
        "customTagPlaceholder": "Add your own tag",
        "addCustomTag": "Add",
        "retakePhoto": "Retake photo",
        "replacePhoto": "Replace photo",
        "confirmReplacement": "Replace",
        "confirmAndContinue": "Confirm and continue",
        "confirmAndReturnToOrder": "Save and return to task",
        "saveChanges": "Save changes",
        "saving": "Saving…",
        "mainTagRequired": "Choose the main tag to save this photo.",
        "confirmHint": "Changes will be saved after you confirm this screen.",
        "tags": {
          "stanOgolny": "Overall condition",
          "punktDemontazu": "Dismantling point",
          "mocowanie": "Mounting",
          "instalacja": "Installation",
          "otoczenie": "Surroundings",
          "dojscie": "Access",
          "ryzyko": "Risk",
          "uszkodzenie": "Damage"
        }
      }
    },
    "after": {
      "page": {
        "eyebrow": "Step 3",
        "title": "After dismantling",
        "description": "Add two required photos showing the location after dismantling is complete.",
        "needsFix": "Needs correction",
        "requiredEyebrow": "Required photos",
        "requiredPhotos": "Required photos",
        "requiredProgress": "{completed} of {total} photos ready",
        "requiredBody": "These two shots are required to submit step 3.",
        "extraPhotos": "Extra photos",
        "extraBody": "Optional shots enrich the work documentation when they help show the result after dismantling.",
        "addExtraPhoto": "Add extra photo",
        "extraPhotoKind": "Extra photo",
        "lockedHelper": "This photo is locked until the decision is made.",
        "submitting": "Sending",
        "hero": {
          "approvedTitle": "You can finish the task",
          "approvedBody": "Everything is ready for step 3. The task is waiting only for your final close.",
          "submitTitle": "Send photos for approval",
          "nextTitle": "Next photo",
          "fallbackBody": "Photos will be visible in the work documentation."
        },
        "approvedPanel": {
          "title": "Step 3 approved",
          "body": "This is the last step. You can finish the task."
        },
        "checklist": {
          "done": "Done",
          "current": "Now",
          "pending": "To do"
        }
      },
      "review": {
        "back": "Back",
        "refresh": "Refresh",
        "contextLabel": "After dismantling",
        "extraFallbackLabel": "Extra photo",
        "captureTitle": "Take a photo",
        "useCamera": "Use camera",
        "badge": "After dismantling",
        "body": "This shot will be added to the work documentation.",
        "confirmReplacement": "Replace photo",
        "confirmAndContinue": "Save and continue",
        "confirmAndReturnToOrder": "Save and return to task",
        "save": "Save",
        "replacePhoto": "Replace photo",
        "footerLabel": "Work documentation label:"
      },
      "presentation": {
        "slots": {
          "roomAfterDemolition": {
            "label": "Room after demolition",
            "helper": "Show the whole room after the equipment has been removed."
          },
          "workAreaAfter": {
            "label": "Work area after completion",
            "helper": "Show the work area after demolition and cleanup."
          }
        },
        "waiting": {
          "label": "Waiting for approval",
          "helper": "After-demolition photos have been sent. We are waiting for approval."
        },
        "approved": {
          "helper": "After-demolition state has been accepted. You can finish the order.",
          "cta": "Finish order"
        },
        "draft": {
          "helper": "Take 2 after-demolition room photos and send them for approval."
        },
        "correction": {
          "helper": "Photos were rejected. Correct or replace photos and send this step again."
        },
        "action": {
          "submit": "Send for approval"
        }
      }
    },
    "afterCompleted": {
      "presentation": {
        "statusLabel": "Task completed",
        "helper": "Everything is saved. You can calmly move on to the next task.",
        "cta": "Back to task list"
      },
      "page": {
        "orderPrefix": "Task",
        "title": "Congratulations, the task is complete",
        "subtitle": "Everything is saved. You can calmly move on to the next task.",
        "button": "Back to task list"
      }
    },
    "afterFinalize": {
      "page": {
        "title": "Finishing task",
        "subtitle": "One moment. We are saving the task completion.",
        "errorTitle": "Could not complete the task.",
        "errorSubtitle": "Try again or go back to the task details.",
        "retry": "Try again",
        "back": "Back to details"
      }
    },
    "camera": {
      "badge": "Camera",
      "starting": "Starting camera…",
      "capture": "Take photo",
      "cancel": "Cancel",
      "cancelPhoto": "Cancel photo",
      "leavePhotoDraft": "You have an unsaved photo. Leave this screen?",
      "fallbackTitle": "Take or add a photo",
      "fallbackBody": "The in-app camera could not start. Use the system camera or choose a photo from the phone.",
      "permissionDeniedBody": "Allow camera access in browser settings, or use the system camera or choose a photo from the phone.",
      "emptyFrameBody": "The camera preview did not return a photo. Use the system camera or choose a photo from the phone.",
      "fallbackAction": "Take or add a photo"
    },
    "during": {
      "model": {
        "shots": {
          "front": "Front",
          "right": "Right side",
          "left": "Left side",
          "back": "Back"
        },
        "croPhotos": {
          "nameplate": "Nameplate",
          "scaleWithCylinder": "Scale with cylinder"
        }
      },
      "page": {
        "back": "Back",
        "eyebrow": "Step 2",
        "title": "Dismantling",
        "description": "Complete everything from the list. After finishing you will move on.",
        "addObject": "Add object",
        "addNote": "Add note",
        "todoTitle": "To complete",
        "readyTitle": "Ready",
        "allReady": "The whole list is ready.",
        "complete": "Finish dismantling",
        "completeError": "Could not finish dismantling. Check missing data and try again.",
        "completeOfflineBlocked": "Finishing the dismantling needs an internet connection. Your changes are saved locally and will sync once you are back online.",
        "completeOfflineHint": "You are offline. You can finish dismantling once the connection is back.",
        "unnamedObject": "Unnamed object",
        "blockers": {
          "objectPrefix": "Complete photos and data for this object: ",
          "objectsPrefix": "Complete photos and data for these objects: ",
          "objectSuffix": ".",
          "cro": "Complete CRO to finish dismantling.",
          "croAction": "Go to CRO"
        },
        "addObjectSheet": {
          "title": "Add object",
          "body": "Type a name or pick from the list. We'll open the photo screen after adding it.",
          "cancel": "Cancel",
          "confirm": "Add",
          "saveError": "Could not add object. Try again."
        }
      },
      "notes": {
        "title": "Additional information",
        "empty": "No notes.",
        "queued": "Queued",
        "syncing": "Uploading",
        "synced": "Saved",
        "error": "Sync error",
        "retry": "Try again"
      },
      "note": {
        "back": "Back",
        "eyebrow": "Additional information",
        "title": "Add note",
        "description": "A short note will appear in the coordinator work documentation.",
        "bodyLabel": "Note",
        "bodyHint": "Maximum 300 characters.",
        "required": "Enter note text.",
        "maxLength": "The note can have up to 300 characters.",
        "save": "Save note",
        "saveError": "Could not save the note. Try again."
      },
      "guard": {
        "errorTitle": "Could not check Start work state",
        "errorBody": "We need to confirm the current step state from the server before photo editing is unlocked.",
        "loadingTitle": "Checking Start work state",
        "loadingBody": "Loading the current step state from the server so an old photo version is not opened.",
        "retry": "Check again"
      },
      "cro": {
        "saveError": "Could not save CRO.",
        "photoSaveError": "Could not save CRO photo.",
        "quantityError": "Enter the gas quantity as a number in kg.",
        "delegateError": "Could not delegate CRO. Try again.",
        "captureBody": "Take the photo and check it before saving it to CRO.",
        "captureTrigger": "Take photo",
        "preview": "Preview",
        "reviewBody": "If the photo is clear, confirm it. Otherwise retake it.",
        "confirm": "Confirm",
        "confirmDelegation": "Confirm",
        "retake": "Retake",
        "description": "Take two photos and enter the gas quantity in the cylinder. If you delegate this step later, saved photos and kg will be removed.",
        "delegated": "CRO has been delegated to the coordinator. If you want to fill it in again, choose manual completion below.",
        "delegatedTitle": "Done",
        "delegatedBody": "CRO has been delegated to the coordinator. This step is closed on your side.",
        "delegatedCta": "Done, back to the dismantling list",
        "done": "Done",
        "takePhoto": "Take photo",
        "quantityLabel": "How much gas was in the cylinder? (kg)",
        "delegateWarning": "Saved photos and kg will be removed if you delegate CRO to the coordinator after filling it in.",
        "backToOverview": "Dismantling list",
        "delegate": "Delegate to coordinator",
        "resume": "Fill in manually",
        "confirmDeleteTitle": "Remove saved CRO data?",
        "confirmDeleteBody": "Saved photos and kg will be removed from the phone and backend. If you return to CRO later, they will need to be added again."
      },
      "object": {
        "saveError": "Could not save the object. Try again.",
        "eyebrow": "Object",
        "defaultName": "New object",
        "heroBody": "Name the object and move through the shots one by one. After the last photo you will come back here to a ready object.",
        "heroCompleteBody": "Required photos are done. Add extra shots now if they help.",
        "completionTitleSuffix": "object photos done",
        "completionBody": "You can add extra photos or return to the object list.",
        "completionCta": "Done, back to object list",
        "nameLabel": "Object name",
        "catalog": {
          "hint": "Type manually or choose from the typical object list.",
          "listLabel": "Choose from list",
          "loading": "Loading object list...",
          "error": "Could not load the list. Type the name manually."
        },
        "clientWarehouse": "Client warehouse",
        "clientWarehouseHint": "Turn this on only when the object is a client warehouse.",
        "missingOnStore": {
          "label": "Object is not on store",
          "hint": "Use this when the object is physically missing in the location. The object will count as complete without photos; unchecking restores required shots.",
          "badge": "Accepted by exception",
          "comment": "Object is not on store",
          "body": "The object is accepted by exception. Required photos return after unchecking this option."
        },
        "delete": {
          "action": "Delete object",
          "dialogTitle": "Delete this object?",
          "body": "This cannot be undone. The object and any photos will be removed from the list.",
          "cancel": "Cancel",
          "confirm": "Delete",
          "saveError": "Could not delete. Try again."
        },
        "cancelled": {
          "action": "I will not do this object",
          "dialogTitle": "Why will this object not be done?",
          "reasonLabel": "Reason",
          "confirm": "Accept without photos",
          "backToPhotos": "Back to photos",
          "badge": "Accepted without photos",
          "body": "The object is accepted without photos based on the foreman's decision.",
          "edit": "Edit reason",
          "restore": "Restore decision",
          "validation": "Enter a reason, minimum 10 characters.",
          "saveError": "Could not save the decision. Try again.",
          "restoreError": "Could not restore the decision. Try again.",
          "metaFallback": "Foreman decision"
        },
        "missingName": "Fill in the object name to start taking photos.",
        "requiredSection": "Required photos",
        "stepLabel": "Step",
        "extraSection": "Extra photos",
        "extraBadge": "Extra photo",
        "extraCaptureTitle": "Add an extra photo",
        "extraCaptureBody": "Add a shot only when you need to show more than the four required angles.",
        "extraPreviewBody": "This extra photo is already added. Replace it if needed.",
        "extraReviewBody": "If the photo is clear, confirm it. Otherwise retake it.",
        "rowPreviewHint": "Tap to preview or replace the photo.",
        "rowPendingHint": "This photo is still waiting for server confirmation.",
        "rowErrorHint": "The last save failed. Tap and try again.",
        "rowNextHint": "This is the next shot. After confirmation you will move forward.",
        "rowLockedHint": "This shot is queued up. Finish the earlier step first.",
        "primary": {
          "start": "Start photos",
          "continue": "Continue photos",
          "addExtra": "Add extra photo"
        },
        "badges": {
          "preview": "Preview",
          "pending": "Uploading",
          "error": "Save failed",
          "next": "Next",
          "locked": "Queued"
        }
      },
      "shot": {
        "progressLabel": "Step",
        "captureTitlePrefix": "Add",
        "previewTitlePrefix": "Preview",
        "reviewTitlePrefix": "Review",
        "captureBody": "Take the photo and check right away that the frame is clear.",
        "previewBody": "This photo is already saved. Replace it if needed.",
        "reviewBody": "If the frame is clear, confirm it. Retake it if needed.",
        "openCamera": "Open camera",
        "replace": "Replace photo",
        "backToObject": "Back to object",
        "retake": "Retake",
        "confirm": "Confirm",
        "confirmAndContinue": "Confirm and continue",
        "confirmAndReturnToObject": "Confirm and return to object",
        "saveError": "Could not save the photo. Try again."
      }
    },
    "photoEvidence": {
      "extraLabel": "Additional photo {index}",
      "runtime": {
        "beforeStartIntentError": "Could not prepare the start step. Try again.",
        "beforeSubmitIntentError": "Could not send the package. Try again.",
        "afterStartIntentError": "Could not prepare the after-dismantling step. Try again.",
        "afterSubmitIntentError": "Could not send after-dismantling photos. Try again.",
        "entryRetagSaveError": "Could not save tags. Try again.",
        "entryPhotoSaveError": "Could not upload the photo. Try again.",
        "missingLocalPhoto": "Local photo was not found. Take it again."
      }
    }
  }
} as const
