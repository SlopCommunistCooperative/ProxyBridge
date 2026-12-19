# ProxyBridge NSH

[Windows x64 安装包](https://github.com/SlopCommunistCooperative/ProxyBridge/releases/download/nsh-v0.5.0/ProxyBridge-NSH-v0.5.0-windows-x64.msi) · [独立解压包](https://github.com/SlopCommunistCooperative/ProxyBridge/releases/download/nsh-v0.5.0/ProxyBridge-NSH-v0.5.0-windows-x64.zip)

本程序包含 NSH 桌面界面、从本仓库编译的 Windows 引擎和 WinDivert 驱动。选择一种方式即可，无需安装原版。请勿同时运行多个代理引擎。

| 版本 | 使用方法 | 引擎运行方式 |
| --- | --- | --- |
| MSI 安装版 | 以管理员权限安装，从开始菜单启动，日常使用普通账户 | Windows 服务 `ProxyBridgeNSHSvc`。安装用户和管理员可使用。通过系统设置卸载时移除服务。 |
| ZIP 解压版 | 完整解压到空目录，以管理员身份运行 `ProxyBridge NSH.exe` | 启动代理时创建同目录的 `ProxyBridgeEngine.exe`，停止或退出时回收。无需注册应用服务。 |

首次打开只读取配置。启用代理时，内核驱动由随附的 WinDivert 加载。更换版本前请从托盘退出，避免把两个版本解压到同一目录。

## 使用

1. 首屏点击 **添加代理服务器** 即可填写 SOCKS5 或 HTTP 代理。HTTP 仅支持 TCP。若只需直连或阻断，选择 **仅设直连或阻断**。
2. 保存后点击 **配置分流规则**。也可以从 **规则** 页新增或启用已有规则。填写进程名，例如 `browser.exe`。多个值用分号分隔。主机和端口留空表示全部。规则按列表顺序匹配，第一条命中的规则生效。
3. 在 **连接** 视图看到 **准备就绪** 后点击电源按钮。窗口将显示当前通过代理的连接。选择一条连接，底部会显示完整目标和运行中实际使用的规则及代理。日志页支持搜索，可在离开该页前撤销最近一次清空。

**暂停代理** 让新连接直连。**停止代理** 结束本次引擎会话。运行期间保存的改动会在下次启动代理时应用。关闭窗口会隐藏到托盘，点击托盘图标或再次启动程序可恢复。从标题栏的 **更多操作（…）** 或托盘菜单选择 **退出客户端** 结束进程。

## 桌面操作与快捷键

标题栏可以切换连接、代理、规则和日志四个视图。拖动空白区域移动窗口，双击可最大化或还原。切换视图时，标题栏仍能控制运行中的会话。

连接表支持拖动列边界调整宽度，点击列标题依次按升序、降序和原始顺序显示。上传与下载按字节数排序。选择行后可以用方向键查看相邻连接，右键可复制目标地址、进程名或整条路径。输入搜索条件后仍可按 TCP 或 UDP 筛选。

窗口默认尺寸为 1060 × 660，最小尺寸为 800 × 540。代理和规则编辑器在对应列表下展开。窗口较窄时，顶部保留所有文字标签。编辑没有保存时不能启动代理，切换页面或退出会先提示确认。点击 **取消** 直接舍弃当前编辑。

| 按键 | 操作 |
| --- | --- |
| Ctrl+1 至 Ctrl+4 | 切换实时连接、代理服务器、分流规则、运行日志 |
| Ctrl+N | 在代理或规则列表中新增 |
| Ctrl+S | 保存当前表单 |
| Ctrl+F | 在连接表或日志页聚焦搜索 |
| Esc | 从表单返回、收起连接详情或清除搜索 |
| ↑ / ↓ | 在连接表中选择相邻行 |
| Ctrl+Shift+H | 隐藏到托盘 |
| Ctrl+Shift+Q | 退出客户端 |
| F1 | 查看快捷键 |

## 配置和限制

- 客户端将配置保存到 `%LOCALAPPDATA%\ProxyBridge-NSH\profile.dat`，使用当前 Windows 账户的 DPAPI 加密。原客户端的配置文件保持独立。当前版本不导入原版配置。
- 安装版与原版使用不同的服务、管道和权限配置。解压版不访问已安装的应用服务。程序文件损坏时请修复安装或重新完整解压。
- 连接页显示最近一次快照，最多 400 条。上传和下载为快照中各连接的累计字节数。搜索只筛选可见行，合计仍覆盖整个快照。日志只保留最近 500 条，退出后清空。
- 仅支持单个配置。暂不支持代理链或开机自启。

## 本地开发

进入仓库的 `Windows/ProxyBridge-NSH` 目录。使用 PowerShell 7、rustup、MSVC C++ 构建工具和 Windows SDK。项目通过 `rust-toolchain.toml` 指定 Rust 1.97.0。脚本首次运行会将 NSH 0.10.1 和 TypeScript 7.0.2 下载到项目的 `.nsh\tools` 目录并验证 SHA-256。

```powershell
.\scripts\nsh.ps1 run
```

运行格式检查、Clippy、Rust 测试、TSX 类型检查、打包检查和 Windows 窗口测试。

```powershell
.\scripts\verify.ps1
```

构建 MSI 和 ZIP，输出目录为 `dist\windows-x64`。构建脚本校验 WinDivert 和 WiX 下载包，编译核心与引擎，然后核对 MSI 与 ZIP 的载荷并通过解压版进程测试握手和配置。直接运行开发宿主仅用于 UI 调试。

```powershell
..\compile.ps1 -NSH
```

安装 MSI 后，可在退出客户端后运行 `.\scripts\verify.ps1 -WithService` 测试专用服务的握手、规则和快照。测试不启动流量转发。使用 `-Package` 可在验证后打包。

[0.2.0 人机工效审核](docs/ux-audit.md) · [0.4.0 桌面设计](DESIGN.md) · [决策与验证记录](docs/audit.tsv) · [引擎协议](../src/service/pb_proto.h) · [NSH Windows 文档](https://nsh.dev/zh-CN/docs/windows/)
