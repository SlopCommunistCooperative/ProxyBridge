use std::fs::{File, OpenOptions};
use std::io::{self, Read, Write};
use std::os::windows::{fs::OpenOptionsExt, io::AsRawHandle};
use std::ptr::null;
use std::sync::mpsc::{Receiver, TrySendError, sync_channel};
use windows_sys::Win32::Foundation::{
    ERROR_ACCESS_DENIED, ERROR_FILE_NOT_FOUND, ERROR_PIPE_BUSY, GENERIC_READ, GENERIC_WRITE,
};
use windows_sys::Win32::Storage::FileSystem::{FILE_WRITE_ATTRIBUTES, SECURITY_IDENTIFICATION};
use windows_sys::Win32::System::Pipes::{
    GetNamedPipeServerProcessId, PIPE_READMODE_MESSAGE, SetNamedPipeHandleState,
};
use windows_sys::Win32::System::Services::{
    CloseServiceHandle, OpenSCManagerW, OpenServiceW, QueryServiceStatusEx, SC_MANAGER_CONNECT,
    SC_STATUS_PROCESS_INFO, SERVICE_QUERY_STATUS, SERVICE_RUNNING, SERVICE_STATUS_PROCESS,
};
use windows_sys::core::w;

use crate::wire::{self, MAX_MESSAGE};

pub(crate) fn connect() -> Result<(File, File), String> {
    let control = open(r"\\.\pipe\ProxyBridgeNSHCtl", GENERIC_READ | GENERIC_WRITE)?;
    let events = open(
        r"\\.\pipe\ProxyBridgeNSHEvt",
        GENERIC_READ | FILE_WRITE_ATTRIBUTES,
    )?;
    let pid = service_pid()?;
    for pipe in [&control, &events] {
        let handle = pipe.as_raw_handle();
        let mut server = 0;
        if unsafe { GetNamedPipeServerProcessId(handle, &mut server) } == 0 || server != pid {
            return Err("管道进程与 ProxyBridgeNSHSvc 不符，已拒绝连接".into());
        }
        if unsafe { SetNamedPipeHandleState(handle, &PIPE_READMODE_MESSAGE, null(), null()) } == 0 {
            return Err(format!(
                "无法设置管道消息模式：{}",
                io::Error::last_os_error()
            ));
        }
    }
    Ok((control, events))
}

fn open(name: &str, access: u32) -> Result<File, String> {
    use std::time::{Duration, Instant};

    let deadline = Instant::now() + Duration::from_millis(1500);
    loop {
        let err = match OpenOptions::new()
            .access_mode(access)
            .security_qos_flags(SECURITY_IDENTIFICATION)
            .share_mode(0)
            .open(name)
        {
            Ok(file) => return Ok(file),
            Err(err) => err,
        };
        match err.raw_os_error().map(|code| code as u32) {
            // ProxyBridgeNSHSvc recreates both single-instance pipes between clients.
            Some(ERROR_FILE_NOT_FOUND | ERROR_PIPE_BUSY) if Instant::now() < deadline => {
                std::thread::sleep(Duration::from_millis(40));
            }
            Some(ERROR_PIPE_BUSY) => {
                return Err("代理服务已被占用，请先退出其他 ProxyBridge 客户端".into());
            }
            Some(ERROR_ACCESS_DENIED) => return Err("当前账户无权使用 ProxyBridge 服务".into()),
            Some(ERROR_FILE_NOT_FOUND) => {
                return Err("未找到内置服务，请修复安装或重新启动 ProxyBridgeNSHSvc".into());
            }
            _ => return Err(format!("无法连接 ProxyBridge 服务：{err}")),
        }
    }
}
fn service_pid() -> Result<u32, String> {
    let mut status = SERVICE_STATUS_PROCESS::default();
    let mut needed = 0;
    unsafe {
        let scm = OpenSCManagerW(null(), null(), SC_MANAGER_CONNECT);
        if scm.is_null() {
            return Err("无法打开 Windows 服务管理器".into());
        }
        let service = OpenServiceW(scm, w!("ProxyBridgeNSHSvc"), SERVICE_QUERY_STATUS);
        CloseServiceHandle(scm);
        if service.is_null() {
            return Err("无法核验 ProxyBridgeNSHSvc 的服务身份".into());
        }
        let ok = QueryServiceStatusEx(
            service,
            SC_STATUS_PROCESS_INFO,
            (&raw mut status).cast(),
            size_of::<SERVICE_STATUS_PROCESS>() as u32,
            &mut needed,
        );
        CloseServiceHandle(service);
        if ok == 0 || status.dwCurrentState != SERVICE_RUNNING || status.dwProcessId == 0 {
            return Err("无法确认 ProxyBridgeNSHSvc 正在运行".into());
        }
    }
    Ok(status.dwProcessId)
}

pub(crate) trait Control: Send {
    fn exchange(&mut self, request: &[u8]) -> Result<Vec<u8>, String>;
}

impl Control for File {
    fn exchange(&mut self, request: &[u8]) -> Result<Vec<u8>, String> {
        let n = self
            .write(request)
            .map_err(|e| format!("服务请求失败：{e}"))?;
        if n != request.len() {
            return Err("服务请求写入不完整".into());
        }
        let mut reply = vec![0; MAX_MESSAGE];
        let n = self
            .read(&mut reply)
            .map_err(|e| format!("服务响应失败：{e}"))?;
        reply.truncate(n);
        Ok(reply)
    }
}

// The service may synchronously send events before replying on the control pipe.
pub(crate) fn read_events(
    mut read: impl FnMut(&mut [u8]) -> io::Result<usize> + Send + 'static,
) -> Result<Receiver<String>, String> {
    let (tx, rx) = sync_channel(512);
    std::thread::Builder::new()
        .name("proxybridge-events".into())
        .spawn(move || {
            let mut buf = [0; 8192];
            let mut skipped = 0u64;
            while let Ok(n) = read(&mut buf) {
                let Ok(mut line) = wire::event(&buf[..n]) else {
                    break;
                };
                if skipped > 0 {
                    line = format!("已跳过 {skipped} 条日志 · {line}");
                }
                match tx.try_send(line) {
                    Ok(()) => skipped = 0,
                    Err(TrySendError::Full(_)) => skipped += 1,
                    Err(TrySendError::Disconnected(_)) => break,
                }
            }
        })
        .map_err(|e| format!("无法启动服务日志读取线程：{e}"))?;
    Ok(rx)
}
