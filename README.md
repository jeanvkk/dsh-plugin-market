# jeanvkk 的 DSH 插件市场

面向 **DeepSeek Harness Desktop 0.3.0-rc.3** 的自托管插件市场。市场复用 DSH 自带的 **Plugin Manager** 和实验性 **自定义插件索引（pluginMarket）**，本仓库只维护索引、插件包和发布工具。

## 用户使用

当前这台桌面已启用「自定义插件索引」，并通过国内可访问的 **gh-proxy 镜像**配置索引源与插件下载地址。日常安装不需要再改配置，也不要求 DSH 主机直连 `github.com`。

1. 打开 DSH 侧栏的 **插件**。
2. 打开 **发现** 标签页。
3. 在索引菜单中选择 **jeanvkk 的 DSH 插件市场**。
4. 搜索或浏览插件，点击 **安装**，核对来源后确认。
5. 安装完成后在 **已安装** 中启用、停用或移除。

手动添加 Git 索引源时，使用：

```text
git+https://gh-proxy.com/https:/github.com/jeanvkk/dsh-plugin-market.git
```

镜像站是 **https://gh-proxy.com/**。上面的地址把原始仓库
`https://github.com/jeanvkk/dsh-plugin-market` 作为路径传给镜像；
索引中的每个 Git 版本也会把 `source.url` 写成镜像地址，因此 `pnpm`/Git 安装插件时不会直连 GitHub。
这里使用 `https:/`（单斜杠）是刻意为之：DSH 校验 Git 来源 URL 时要求路径是普通仓库分段，
而 gh-proxy 同样接受单斜杠写法。

也可以使用镜像的纯 JSON 地址（无需 Git 读取索引）：

```text
https://gh-proxy.com/https:/raw.githubusercontent.com/jeanvkk/dsh-plugin-market/main/index.json
```

原始上游仍是 `https://github.com/jeanvkk/dsh-plugin-market`；发布时先推送到 GitHub，再由镜像转取。镜像站是第三方服务，可用性可能变化；若需要更换，修改 [market.json](market.json) 的 `sourceUrl` 并重新生成索引即可。

前置条件：DSH 已在 **插件 → 实验性插件** 中启用 **自定义插件索引**；安装 Git 来源的插件需要 Host 的 `PATH` 上能找到 `git`。

## 更新、停用和卸载

- **更新**：仓库中的插件发布新版本后，**发现** 页会按索引里的较新 Git 提交显示 **更新**。更新只支持从 Git 提交安装的副本；本地目录链接、其他仓库或分支安装的副本需要先移除再安装。
- **停用**：在 **已安装** 页关闭该插件，不需要删除代码。
- **卸载**：在 **已安装** 页移除该组合包。
- **依赖管理** 与 **细粒度权限控制** 不在本市场范围内；DSH 仍会对插件声明做自身兼容性检查。Git 提交的插件代码会以 DSH Host 用户权限运行，安装前请确认你信任该索引和对应提交。

## 仓库结构

```text
dsh-plugin-market/
├── index.json                       # 生成的 DSH 插件索引（format 1）
├── market.json                      # 市场元数据、插件标题/图标/分类和发布清单
├── plugins/
│   └── dsh-prompt-optimizer/        # 第一个可安装插件：输入框提示词优化
├── icons/
│   └── prompt-optimizer.svg
├── scripts/
│   └── build-index.mjs              # 从市场元数据和 package.json 生成 index.json
├── LICENSE
└── README.md
```

## 插件清单格式

根目录 `index.json` 使用 DSH 的 **format 1** 索引格式。本市场只使用 Git 来源版本，每个版本的 `source` 固定到精确的 40 位提交 SHA 和目录：

```json
{
  "format": 1,
  "title": { "en": "jeanvkk's DSH plugin market", "zh": "jeanvkk 的 DSH 插件市场" },
  "plugins": [
    {
      "name": "@jeanvkk/dsh-prompt-optimizer",
      "title": { "en": "Prompt optimizer", "zh": "提示词优化" },
      "description": { "en": "One-click prompt rewrite in the composer.", "zh": "一键优化提示词。" },
      "icon": "data:image/svg+xml;base64,PHN2Zy...",
      "versions": [
        {
          "version": "1.0.0",
          "publishTimestamp": 1797522000,
          "engines": { "dsh": ">=0.3.0-rc.3 <0.4.0" },
          "source": {
            "type": "git",
            "url": "https://github.com/jeanvkk/dsh-plugin-market",
            "commit": "0123456789abcdef0123456789abcdef01234567",
            "path": "plugins/dsh-prompt-optimizer"
          }
        }
      ]
    }
  ]
}
```

`index.json` 由脚本生成，不要手改。`market.json` 是发布者维护的源文件；脚本会从对应插件的 `package.json` 读取包名、版本、摘要和 `engines.dsh`，并从 Git 历史取最后修改该插件目录的提交与其时间。Git 索引源的图标必须是绝对 HTTPS URL 或 `data:` URL，不能使用相对路径；在 `market.json` 中用 `iconFile` 指向仓库内图标，脚本会把它内联为 `data:` URL，避免浏览器再向第三方主机请求图标。

## 发布一个新版本

需要 Node.js 20+、Git，以及推送所选 GitHub 仓库的权限。

1. 修改 `plugins/<目录>` 的代码，并提升其 `package.json` 的 `version`。
2. 确保 `package.json` 声明了 `engines.dsh` 和 `dsh.bundle.patch`。
3. 如果要新增插件，把它放到 `plugins/<目录>`，然后在 `market.json` 中增加标题、中文/英文描述、图标、分类和标签。
4. **先提交插件改动**：

   ```powershell
   git add plugins
   git commit -m "release: prompt optimizer 1.0.1"
   ```

5. 生成索引（本机没有把 Git 加入 PATH 时，可先把完整 `git.exe` 路径传给 `GIT_EXECUTABLE`）：

   ```powershell
   npm run build-index
   ```

   脚本会把 `commit` 固定到第 4 步那次提交，并核对提交内与工作区的包名/版本一致。存在未提交的插件改动时会拒绝生成，避免索引指向没有该版本的提交。

6. 提交并推送生成的索引：

   ```powershell
   git add index.json
   git commit -m "chore: publish market index"
   git push
   ```

7. 等待 DSH 的 **发现** 页刷新或点击刷新按钮；安装了旧 Git 版本的客户端应显示 **更新**。CI 或发布前可以运行：

   ```powershell
   npm run check-index
   ```

### 本机发布环境

当前机器的 Git 位于 `D:\software\Git\cmd\git.exe`；DSH 当前进程的 PATH 通过 `D:\pcsuite\git.cmd` 入口找到它。Blender 校园技能和 Blender 本体也在 D 盘，不受本仓库影响。

## 设计边界

- 只用 DSH 现有 Plugin Manager 安装、更新、停用和卸载，不维护第二套安装器。
- 索引指向 GitHub 上不可变的 Git 提交（通过 gh-proxy 镜像读取/下载）；更新只能沿同一仓库、同一目录的提交前进。
- `market.json` 与 GitHub 仓库是唯一事实源，`sourceUrl` 决定 DSH 实际使用的可访问镜像；没有官方公共索引依赖。
- 索引没有签名，DSH 会校验格式和兼容性但不会认证第三方声明。只添加可信索引源，并在安装确认框中核对仓库、提交和路径。
