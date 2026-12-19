---
name: ProxyBridge NSH
description: Windows 桌面应用的浅色网络检查器
colors:
  primary: "#5155CA"
  primary-hover: "#464AB9"
  primary-active: "#373BA4"
  tint: "#EEEDFF"
  selection: "#E8EBFF"
  ink: "#202333"
  muted: "#5A6074"
  paper: "#F7F8FB"
  surface: "#FFFFFF"
  line: "#E6E8EF"
  field: "#858BA0"
  button-line: "#B7BDCE"
  switch-off: "#737E99"
  shadow: "#1C223F24"
  header: "#F8F9FC"
  danger: "#AE2A32"
  running: "#087155"
  paused: "#895007"
typography:
  title:
    fontSize: "15px"
    fontWeight: 600
  nav:
    fontSize: "13px"
    fontWeight: 600
  body:
    fontSize: "13px"
  action:
    fontSize: "13px"
    fontWeight: 600
  label:
    fontSize: "13px"
    fontWeight: 500
  secondary:
    fontSize: "13px"
  time:
    fontSize: "13px"
    fontFamily: "Consolas"
rounded:
  control: "7px"
  panel: "0px"
spacing:
  icon: "7px"
  compact: "8px"
  row: "13px"
  gutter: "18px"
  form: "16px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    typography: "{typography.action}"
    height: "34px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-primary-active:
    backgroundColor: "{colors.primary-active}"
  button-secondary:
    textColor: "{colors.ink}"
    height: "34px"
    rounded: "{rounded.control}"
  button-compact:
    textColor: "{colors.ink}"
    height: "30px"
    rounded: "{rounded.control}"
  button-danger:
    textColor: "{colors.danger}"
    rounded: "{rounded.control}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "34px"
  nav-selected:
    typography: "{typography.nav}"
    textColor: "{colors.ink}"
    height: "30px"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
  connection-selected:
    backgroundColor: "{colors.selection}"
    textColor: "{colors.ink}"
    height: "37px"
---

# Design System: ProxyBridge NSH

## Overview

用户打开窗口就能判断能否启动代理，运行后能从一行连接追溯到实际生效的规则。四个视图、会话操作和窗口控制共用一条标题栏。编辑器和详情停靠在所属列表下方。

## Colors

白色数据区配灰紫色标题栏。蓝紫色用于可执行的主要操作和焦点。选中行铺满淡紫底色，键盘焦点另有描边。运行、暂停和失败状态分别有绿色、棕色和红色标识，并保留状态文字。

## Typography

使用 Windows 系统字体，命令和表格正文 13，状态栏 12，配置标题 19，就绪状态 18。日志时间用 Consolas。数值列向右对齐，PID 和传输量使用等宽数字。

## Layout

默认客户区 1060 × 660，最小 800 × 540。标题栏高 60，搜索和操作工具栏最低 58，状态栏高 36。宽度不足 1000 时隐藏品牌文字，保留图标和四个视图名称。标题栏空白区用于拖动窗口。

未运行时，左侧电源区占宽度的 34%，最大宽度 420。代理、分流规则与默认处理各占一行。启动后全宽显示连接表，行高 37，表头高 36。首列固定，列宽可拖动。排序时详情跟随连接标识。服务器行高 47，规则行高 58。底部编辑器高 294，最多占工作区 76%。

## Elevation & Depth

工作区贴合窗口四边，工具栏、表头、数据区和详情区之间使用 1 像素分隔线。选中标签和电源按钮使用轻微投影。

## Shapes

表格和停靠区直角。普通控件圆角 7，分段控件外框圆角 10。电源按钮为圆形，周围刻度不显示数值。

## Components

- 标题栏的更多菜单承载会话操作、帮助、隐藏和退出。关闭窗口隐藏到托盘。
- 运行时右上角固定显示暂停或恢复与停止按钮。配置未就绪、未保存以及操作进行中时，相应命令不可用。
- 连接表使用 NSH DataTable，支持方向键、鼠标、排序、拖动列宽与右键菜单。路径详情可复制。
- 编辑器在对应列表下展开，正在修改的行高亮。保存、取消固定在右下角。离开未保存的编辑时确认。

## Do's and Don'ts

- 保持导航位置稳定，协调小窗口中的字段标签和输入宽度。
- 不在客户区重复应用标题，不放欢迎插图和大号页面标题。
- 不用新配置解释已建立的连接，不把快照总量表述为整个会话的总量。
