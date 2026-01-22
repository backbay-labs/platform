// apps/origin/client/desktop/src-tauri/src/workcell_os/commands.rs
use super::{ChatMessage, InputEvent, WorkcellConnectionState, WorkcellOSState};
use tauri::{AppHandle, State};

#[tauri::command]
pub async fn connect_workcell_os(
    app_handle: AppHandle,
    workcell_id: String,
    config_path: String,
    state: State<'_, WorkcellOSState>,
) -> Result<(), String> {
    // Ensure app handle is set before connecting
    state.set_app_handle(app_handle).await;

    state
        .connect(&workcell_id, &config_path)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn disconnect_workcell_os(
    workcell_id: String,
    state: State<'_, WorkcellOSState>,
) -> Result<(), String> {
    state
        .disconnect(&workcell_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_workcell_os_state(
    workcell_id: String,
    state: State<'_, WorkcellOSState>,
) -> Result<Option<WorkcellConnectionState>, String> {
    Ok(state.get_state(&workcell_id).await)
}

#[tauri::command]
pub async fn send_workcell_input(
    workcell_id: String,
    event: InputEvent,
    state: State<'_, WorkcellOSState>,
) -> Result<(), String> {
    state
        .send_input(&workcell_id, event)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn send_workcell_chat(
    workcell_id: String,
    message: ChatMessage,
    state: State<'_, WorkcellOSState>,
) -> Result<(), String> {
    state
        .send_chat(&workcell_id, message)
        .await
        .map_err(|e| e.to_string())
}
