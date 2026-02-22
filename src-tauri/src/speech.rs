use std::ptr::NonNull;
use std::sync::{mpsc, Arc, Mutex};
use tauri::{AppHandle, Emitter};

use objc2::rc::Retained;
use objc2::AnyThread;
use objc2_avf_audio::{AVAudioEngine, AVAudioPCMBuffer, AVAudioTime};
use objc2_foundation::NSError;
use objc2_speech::{
    SFSpeechAudioBufferRecognitionRequest, SFSpeechRecognitionRequest,
    SFSpeechRecognitionResult, SFSpeechRecognitionTask, SFSpeechRecognizer,
    SFSpeechRecognizerAuthorizationStatus,
};

use block2::RcBlock;

struct SpeechState {
    engine: Option<Retained<AVAudioEngine>>,
    task: Option<Retained<SFSpeechRecognitionTask>>,
    request: Option<Retained<SFSpeechAudioBufferRecognitionRequest>>,
}

unsafe impl Send for SpeechState {}

static SPEECH: std::sync::LazyLock<Arc<Mutex<SpeechState>>> =
    std::sync::LazyLock::new(|| {
        Arc::new(Mutex::new(SpeechState {
            engine: None,
            task: None,
            request: None,
        }))
    });

#[derive(Clone, serde::Serialize)]
struct SpeechEvent {
    text: String,
    is_final: bool,
}

/// Request speech recognition permission from macOS.
/// Returns "authorized", "denied", "restricted", or "not_determined".
#[tauri::command]
pub fn request_speech_permission() -> Result<String, String> {
    let (tx, rx) = mpsc::channel();

    unsafe {
        let handler = RcBlock::new(move |status: SFSpeechRecognizerAuthorizationStatus| {
            let _ = tx.send(status);
        });

        SFSpeechRecognizer::requestAuthorization(&handler);
    }

    // Wait for the authorization callback (macOS shows dialog if needed)
    let status = rx
        .recv_timeout(std::time::Duration::from_secs(60))
        .map_err(|_| "Timed out waiting for speech permission".to_string())?;

    let result = if status == SFSpeechRecognizerAuthorizationStatus::Authorized {
        "authorized"
    } else if status == SFSpeechRecognizerAuthorizationStatus::Denied {
        "denied"
    } else if status == SFSpeechRecognizerAuthorizationStatus::Restricted {
        "restricted"
    } else {
        "not_determined"
    };

    Ok(result.to_string())
}

#[tauri::command]
pub fn start_listening(app: AppHandle) -> Result<(), String> {
    // Check authorization status first
    let auth_status = unsafe { SFSpeechRecognizer::authorizationStatus() };

    if auth_status == SFSpeechRecognizerAuthorizationStatus::Denied {
        return Err(
            "Speech recognition denied. Open System Settings → Privacy & Security → Speech Recognition and enable Canvas."
                .to_string(),
        );
    }

    if auth_status == SFSpeechRecognizerAuthorizationStatus::Restricted {
        return Err("Speech recognition is restricted on this device.".to_string());
    }

    if auth_status != SFSpeechRecognizerAuthorizationStatus::Authorized {
        return Err(
            "Speech recognition not authorized. Call request_speech_permission first."
                .to_string(),
        );
    }

    let mut state = SPEECH.lock().map_err(|e| e.to_string())?;

    // Stop any existing session
    stop_inner(&mut state);

    unsafe {
        // Create recognizer for en-US
        let locale_str = objc2_foundation::NSString::from_str("en-US");
        let locale = objc2_foundation::NSLocale::initWithLocaleIdentifier(
            objc2_foundation::NSLocale::alloc(),
            &locale_str,
        );
        let recognizer =
            SFSpeechRecognizer::initWithLocale(SFSpeechRecognizer::alloc(), &locale)
                .ok_or("Failed to create speech recognizer")?;

        if !recognizer.isAvailable() {
            return Err("Speech recognition not available on this Mac".to_string());
        }

        // Create audio buffer request
        let request = SFSpeechAudioBufferRecognitionRequest::new();
        request.setShouldReportPartialResults(true);

        // Create audio engine
        let engine = AVAudioEngine::new();
        let input_node = engine.inputNode();

        // Get the native format from the input node
        let bus: usize = 0;
        let format = input_node.outputFormatForBus(bus);

        // Install tap on input node to feed audio to the recognizer
        let request_clone = request.clone();
        let tap_block = RcBlock::new(
            move |buffer: NonNull<AVAudioPCMBuffer>, _when: NonNull<AVAudioTime>| {
                let buf = buffer.as_ref();
                request_clone.appendAudioPCMBuffer(buf);
            },
        );

        let tap_ptr: *mut block2::Block<
            dyn Fn(NonNull<AVAudioPCMBuffer>, NonNull<AVAudioTime>),
        > = &*tap_block as *const _ as *mut _;

        input_node.installTapOnBus_bufferSize_format_block(bus, 1024, Some(&format), tap_ptr);

        // Start audio engine (this triggers macOS microphone permission dialog)
        engine.prepare();
        engine
            .startAndReturnError()
            .map_err(|e| format!("Failed to start audio engine: {}", e))?;

        // Start recognition task
        let app_clone = app.clone();
        let result_handler = RcBlock::new(
            move |result: *mut SFSpeechRecognitionResult, error: *mut NSError| {
                if let Some(result) = result.as_ref() {
                    let transcription = result.bestTranscription();
                    let text = transcription.formattedString().to_string();
                    let is_final = result.isFinal();

                    let _ = app_clone.emit(
                        "speech-result",
                        SpeechEvent { text, is_final },
                    );
                }

                if let Some(err) = error.as_ref() {
                    log::error!("Speech recognition error: {}", err);
                }
            },
        );

        let request_ref: &SFSpeechRecognitionRequest = std::mem::transmute(&*request);

        let task = recognizer.recognitionTaskWithRequest_resultHandler(
            request_ref,
            &result_handler,
        );

        state.engine = Some(engine);
        state.task = Some(task);
        state.request = Some(request);
    }

    Ok(())
}

#[tauri::command]
pub fn stop_listening() -> Result<(), String> {
    let mut state = SPEECH.lock().map_err(|e| e.to_string())?;
    stop_inner(&mut state);
    Ok(())
}

fn stop_inner(state: &mut SpeechState) {
    unsafe {
        if let Some(ref engine) = state.engine {
            engine.inputNode().removeTapOnBus(0);
            engine.stop();
        }
        if let Some(ref request) = state.request {
            request.endAudio();
        }
        if let Some(ref task) = state.task {
            task.cancel();
        }
    }

    state.engine = None;
    state.task = None;
    state.request = None;
}
