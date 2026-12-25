//! Says where the probe failed. Only the automatic checks turn it on.
use windows::Win32::Foundation::HMODULE;
use windows::Win32::System::Diagnostics::Debug::{
    EXCEPTION_POINTERS, RtlCaptureStackBackTrace, SetUnhandledExceptionFilter,
};
use windows::Win32::System::LibraryLoader::{
    GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS, GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
    GetModuleFileNameW, GetModuleHandleExW,
};
use windows::core::PCWSTR;

pub fn listen() {
    unsafe { SetUnhandledExceptionFilter(Some(last)) };
}

unsafe extern "system" fn last(info: *const EXCEPTION_POINTERS) -> i32 {
    unsafe {
        let record = &*(*info).ExceptionRecord;
        eprintln!(
            "CRASH {:08x} at {} touching {:x?}",
            record.ExceptionCode.0,
            place(record.ExceptionAddress as usize),
            &record.ExceptionInformation[..2],
        );
        let mut frames = [std::ptr::null_mut(); 48];
        let count = RtlCaptureStackBackTrace(0, &mut frames, None);
        for frame in &frames[..count.into()] {
            eprintln!("CRASH   from {}", place(*frame as usize));
        }
    }
    0
}

fn place(address: usize) -> String {
    let mut module = HMODULE::default();
    let mut name = [0; 260];
    let length = unsafe {
        let _ = GetModuleHandleExW(
            GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
            PCWSTR(address as *const u16),
            &mut module,
        );
        GetModuleFileNameW(Some(module), &mut name)
    };
    let path = String::from_utf16_lossy(&name[..length as usize]);
    let file = path.rsplit('\\').next().unwrap_or("?");
    format!("{file}+{:x}", address.wrapping_sub(module.0 as usize))
}
