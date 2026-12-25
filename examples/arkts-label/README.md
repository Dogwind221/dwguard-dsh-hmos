# 一个参数让整个鸿蒙应用编译失败

用户只想让按钮在点击后显示 Welcome。Agent 把赋值提取到 updateLabel 中，为了接受任意参数，给 value 写了 any。界面预期看起来合理，但这段代码无法打包。

## 运行示例

在源码仓库根目录使用 Node.js 20 或更高版本。首次运行先执行 `npm ci`，然后运行下面的命令。

```sh
node examples/arkts-label/run.mjs
```

示例在系统临时目录创建独立工程，通过仓库内的 GPT stdio 服务依次检查两个版本。它不会连接设备、调用模型或改写你的工程。终端会打印两份审计 JSON 的保存路径。

两份审计都提交结构化证据：文件、行号、原文引用、期望值、实际值和来源。工具会重读当前源码做位置与值核对；修复前断言不一致，结果显示 `Failed`；修复后位置与 `string` 一致，结果显示 `Verified`。这只证明源码层面的事实，不代表真机点击效果。

## 1. 任务包

[task.json](task.json) 只保留一个可观察的目标。审计时核对参数类型、赋值语句和点击回调。扫描为这条要求分配 `L-01` 并记录文件摘要。

```json
{
  "path": "Index.ets",
  "requirement": "按钮点击回调应将字符串 Welcome 传给 updateLabel。参数必须显式声明为 string，并赋给 message。本次只验收类型和调用关系。"
}
```

## 2. 第一次审计

[修复前的 Index.ets](before.ets) 第 6 行命中 `ARKTS-ANY-001`。即使审计者误填 pass，轻量审计仍会在本地重新检查并拒绝。第一次审计结束，不会向编码 Agent 自动发送下一轮任务。

在本机 DevEco CLI 1.3.10、目标 SDK 26.0.0 的独立实验工程中，将同一文件放到 `entry/src/main/ets/pages/Index.ets` 并执行 `devecocli build`。实际退出码为 1，以下摘录去掉了本机绝对路径。

```text
1 ERROR: 10605008 ArkTS Compiler Error
Error Message: Use explicit types instead of "any", "unknown" (arkts-no-any-unknown)
Index.ets:6:30
```

## 3. 返工与复核

只改动一个类型。可对照[完整修复文件](after.ets)。

```diff
-  private updateLabel(value: any): void {
+  private updateLabel(value: string): void {
     this.message = value;
   }
```

| 检查 | 修复前 | 修复后 |
| --- | --- | --- |
| 轻量扫描 | 1 个 must | 0 个 must |
| 独立核对 | 类型不符 | 第 6 行接收 string，第 7 行赋值，第 13 行传入 Welcome |
| 轻量审计 | 未通过 | 新扫描通过 |
| 实验工程编译 | 退出码 1 | 退出码 0，生成未签名 HAP |

两次 CLI lint 的报告都显示 `Files checked: 0`，文件覆盖范围无法确认。编译器明确区分了两个版本。示例脚本只重放静态扫描和审计，表中的编译结果来自单独执行的真实构建。没有验证真机上的实际点击效果。
