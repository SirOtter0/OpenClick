//! What OpenClick asks of Windows for itself.
use crate::window::Window;
use std::ffi::c_void;
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Threading::{
    GetCurrentProcess, PROCESS_POWER_THROTTLING_CURRENT_VERSION,
    PROCESS_POWER_THROTTLING_EXECUTION_SPEED, PROCESS_POWER_THROTTLING_IGNORE_TIMER_RESOLUTION,
    PROCESS_POWER_THROTTLING_STATE, ProcessPowerThrottling, SetProcessInformation,
};
use windows::Win32::UI::WindowsAndMessaging::{
    FindWindowW, GetForegroundWindow, HWND_NOTOPMOST, HWND_TOPMOST, IsIconic, SW_RESTORE,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SetForegroundWindow, SetWindowPos, ShowWindow,
};
use windows::core::w;

/// Brings a window of OpenClick to the front. Windows allows it after a click or a key that was
/// for OpenClick. Otherwise the window rises above the others and leaves them the keyboard.
pub fn front(window: isize) {
    let window = HWND(window as *mut c_void);
    // SAFETY: Windows checks the handle before it uses it.
    unsafe {
        if IsIconic(window).as_bool() {
            let _ = ShowWindow(window, SW_RESTORE);
        }
        let _ = SetForegroundWindow(window);
        if GetForegroundWindow() == window {
            return;
        }
        let only_order = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;
        let _ = SetWindowPos(window, Some(HWND_TOPMOST), 0, 0, 0, 0, only_order);
        let _ = SetWindowPos(window, Some(HWND_NOTOPMOST), 0, 0, 0, 0, only_order);
    }
}

/// Whether the taskbar takes messages now. Windows makes everybody wait for it who changes an icon
/// next to the clock.
pub fn taskbar_answers() -> bool {
    // SAFETY: the name is a text that ends with a zero.
    let bar = unsafe { FindWindowW(w!("Shell_TrayWnd"), None) };
    bar.is_ok_and(|bar| Window(bar).answers().is_ok())
}

/// Windows may slow a program down that shows no window. The clicks have to keep their pace.
pub fn full_speed() {
    let state = PROCESS_POWER_THROTTLING_STATE {
        Version: PROCESS_POWER_THROTTLING_CURRENT_VERSION,
        ControlMask: PROCESS_POWER_THROTTLING_EXECUTION_SPEED
            | PROCESS_POWER_THROTTLING_IGNORE_TIMER_RESOLUTION,
        StateMask: 0,
    };
    // SAFETY: the size is that of the value.
    let _ = unsafe {
        SetProcessInformation(
            GetCurrentProcess(),
            ProcessPowerThrottling,
            (&raw const state).cast::<c_void>(),
            size_of_val(&state) as u32,
        )
    };
}
