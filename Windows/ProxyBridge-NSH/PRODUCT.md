# ProxyBridge NSH

<!-- impeccable:product-schema 1 -->

## Platform

Windows x64 原生桌面应用。使用 NSH 0.10.1、TSX 和 Rust。没有 DOM 或 WebView。Impeccable 4.9.2 的平台枚举未包含 Windows。

## Users

本轮假设用户需要首次配置分流，并在日常运行时核对应用走了哪条规则。高频批量维护需求尚未确认。

## Product Purpose

用户可将指定进程的连接交给 SOCKS5 或 HTTP 代理，也可设置直连和阻断。以查看运行状态、当前连接、命中的规则及日志为核验途径。

## Operating Context

Windows 上已运行 ProxyBridgeSvc 4.4.0。服务只允许一个客户端。关闭窗口后驻留托盘，退出客户端时释放会话。客户端启动后处于离线状态。

## Capabilities and Constraints

用户明确启动后才接管流量。保存的配置由当前 Windows 账户加密。保存期间已经运行的代理继续使用原配置，停止再启动后才采用新配置。HTTP 代理仅适用 TCP。启用的规则按顺序首次匹配，匹配不到时直连。

## Product Principles

- 在点击启动前，用户能看清将使用的规则和缺少的配置。
- 会话状态、待应用修改和错误分别表达。
- 查询和编辑不应中断用户正在进行的其他工作。

## Accessibility & Inclusion

本轮假设需要覆盖笔记本小窗口、高 DPI、鼠标和键盘。屏幕阅读器支持尚未验证。

## Evidence on Hand

以 README.md、ui/client.ts、engine/src/profile.rs 和 tests/SessionApp.tsx 为依据。示例连接来源于隔离测试，不得在生产窗口填入模拟流量。
