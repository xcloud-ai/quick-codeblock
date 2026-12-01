/*
 * 代码块快捷插入 - main.ts (TypeScript 源码参考)
 *
 * 这是 main.js 的 TypeScript 版本，供需要类型检查或二次开发的用户参考。
 * 编译方法（需要 obsidian、@types/node、esbuild）：
 *   npm install obsidian @types/node esbuild
 *   esbuild main.ts --bundle --external:obsidian --format=cjs --outfile=main.js
 *
 * 已提供编译好的 main.js，通常无需自行编译。
 *
 * 快捷键由 Obsidian 原生「快捷键」设置页配置并持久化；
 * 设置面板每条语言提供「打开设置快捷键」按钮跳转并自动定位对应命令。
 * 旧版 data.json 自定义快捷键在启动时一次性迁移到原生配置。
 *
 * 双语 UI（中文 / 英文），可在设置面板顶部切换界面语言。
 */
import { App, Editor, MarkdownView, Modal, Notice, Plugin, PluginSettingTab, Setting, TextComponent } from "obsidian";

interface PluginSettings {
  /** 语言列表：每个语言注册独立命令「插入代码块（语言名）」 */
  langs: string[];
  language: "zh" | "en";
}

/** 旧版 data.json 中的自定义快捷键（仅在启动迁移期间使用） */
interface LegacyHotkeyBinding {
  lang: string;
  hotkey: { modifiers: string[]; key: string };
}

const PLUGIN_ID = "quick-codeblock";
const GITHUB_URL = "https://github.com/xcloud-ai/quick-codeblock";

// ================================================================
//  i18n (Bilingual support)  中英双语
// ================================================================

const I18N: Record<string, Record<string, string>> = {
  zh: {
    // Commands
    cmd_insert_pick: "插入代码块（选择语言）",
    cmd_insert_lang: "插入代码块（{lang}）",
    // Modal
    modal_pick_title: "选择代码块语言",
    // Settings - title
    setting_title: "XU Quick CodeBlock（代码块快捷插入）",
    setting_header_desc: "快捷插入代码块并自动定位光标，选中文本自动包裹，每个语言一个独立命令，可在 Obsidian 快捷键设置中自定义绑定。",
    // Settings - language switcher
    setting_language: "界面语言",
    setting_language_desc: "选择设置面板的显示语言",
    lang_zh: "中文",
    lang_en: "English",
    // Settings - hotkeys section
    sec_hotkeys: "快捷键",
    hotkeys_desc: "点击右上角 + 添加语言，每个语言会注册独立命令。输入语言名后点击「打开设置快捷键」，系统将打开快捷键设置页并搜索定位到该命令，按系统规则录制快捷键即可（冲突由系统原生提示）。",
    btn_add_lang: "添加语言",
    lang_placeholder: "语言名，如 python",
    hotkeys_empty: "暂无语言，点击「快捷键」右上角 + 添加",
    btn_open_hotkey: "打开设置快捷键",
    btn_delete_lang: "删除此语言",
    notice_lang_empty: "请先输入语言名",
    notice_reading_mode: "请先切换到编辑模式，再插入代码块",
    notice_hotkeys_located: "已打开快捷键设置并定位到「{name}」",
    notice_hotkeys_open_failed: "无法自动打开，请手动进入：设置 → 快捷键",
    // Settings - docs
    setting_docs: "使用文档",
    setting_docs_desc: "在 GitHub 查看完整使用说明",
    btn_github: "GitHub",
    // Settings - reset
    setting_reset: "恢复默认设置",
    setting_reset_desc: "将所有设置恢复为默认值（界面语言选择会被保留）",
    btn_reset: "重置",
    notice_reset: "设置已恢复为默认值",
  },
  en: {
    // Commands
    cmd_insert_pick: "Insert code block (pick language)",
    cmd_insert_lang: "Insert code block ({lang})",
    // Modal
    modal_pick_title: "Choose code block language",
    // Settings - title
    setting_title: "XU Quick CodeBlock",
    setting_header_desc: "Quickly insert code blocks with cursor auto-positioning, wraps selected text, and registers one command per language for custom hotkey binding in Obsidian.",
    // Settings - language switcher
    setting_language: "UI Language",
    setting_language_desc: "Select the display language for settings panel",
    lang_zh: "中文",
    lang_en: "English",
    // Settings - hotkeys section
    sec_hotkeys: "Hotkeys",
    hotkeys_desc: "Click + to add a language; each language registers its own command. After typing the language name, click \"Open hotkey settings\" — the native hotkeys page opens with the command located in search; record the hotkey there following system rules (conflicts are flagged natively).",
    btn_add_lang: "Add language",
    lang_placeholder: "Language, e.g. python",
    hotkeys_empty: "No languages yet. Click + next to \"Hotkeys\" to add one.",
    btn_open_hotkey: "Open hotkey settings",
    btn_delete_lang: "Delete this language",
    notice_lang_empty: "Please enter a language name first",
    notice_reading_mode: "Please switch to editing mode before inserting a code block.",
    notice_hotkeys_located: "Hotkeys settings opened and located '{name}'",
    notice_hotkeys_open_failed: "Cannot open automatically. Please go to: Settings → Hotkeys manually.",
    // Settings - docs
    setting_docs: "Documentation",
    setting_docs_desc: "View the full usage guide on GitHub",
    btn_github: "GitHub",
    // Settings - reset
    setting_reset: "Reset to defaults",
    setting_reset_desc: "Restore all settings to default values (UI language choice is preserved)",
    btn_reset: "Reset",
    notice_reset: "Settings reset to defaults",
  },
};

const DEFAULT_SETTINGS: PluginSettings = {
  langs: ["python", "shell", "json", "yaml"],
  language: "zh",
};

// ================================================================
//  工具函数（跳转原生快捷键设置页并自动定位命令）
// ================================================================

// 打开原生快捷键设置页；commandName 非空时自动填入搜索框定位
// （原生过滤函数绑定在搜索框 input 事件上，程序化赋值必须派发事件）
function openHotkeysSettings(app: App, commandName?: string): boolean {
  let opened = false;
  try {
    const setting = (app as any).setting;
    if (setting && typeof setting.openTabById === "function") {
      setting.openTabById("hotkeys");
      opened = true;
    }
  } catch {}
  if (!opened) {
    try {
      (app as any).openSettings();
      opened = true;
    } catch {}
  }
  if (!opened) {
    try {
      (app as any).commands.executeCommandById("app:open-settings");
      opened = true;
    } catch {}
  }
  if (opened && commandName) {
    setTimeout(() => locateHotkeySearch(app, commandName), 250);
  }
  return opened;
}

// 定位：等快捷键页搜索框就绪后填入命令名并派发 input 事件
// （就绪检测用「连续两轮输入框元素引用稳定」，防设置页渲染时序竞态）
function locateHotkeySearch(app: App, query: string): void {
  let attempts = 20;
  let lastInput: HTMLInputElement | null = null;
  let stableRounds = 0;
  const locate = () => {
    try {
      const setting = (app as any).setting;
      const tab = setting && setting.activeTab;
      if (tab && tab.searchComponent && tab.searchComponent.inputEl) {
        const input = tab.searchComponent.inputEl as HTMLInputElement;
        if (input === lastInput) {
          stableRounds++;
        } else {
          stableRounds = 0;
          lastInput = input;
        }
        input.value = query || "";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.focus();
        if (stableRounds >= 1) return; // 输入框已稳定且搜索词生效
      }
    } catch {}
    if (--attempts > 0) {
      setTimeout(locate, 120);
    }
  };
  locate();
}

export default class QuickCodeBlockPlugin extends Plugin {
  settings!: PluginSettings;
  /** 旧版 data.json 中的自定义快捷键（migrateLegacyHotkeys 消费后清空） */
  legacyHotkeys: LegacyHotkeyBinding[] = [];
  /** 当前会话已注册的语言命令 id（registerCommands 时 diff 清理失效命令） */
  langCommandIds: Set<string> = new Set();
  /** 待应用的语言改名映射：旧命令 id → 新命令 id（防抖结束后迁移快捷键） */
  pendingRenames: Map<string, string> = new Map();
  /** 语言名输入防抖定时器 */
  private _langSaveTimer: ReturnType<typeof setTimeout> | null = null;

  // i18n helper —— 支持可选的 {placeholder} 参数替换
  t(key: string, params?: Record<string, string>): string {
    const lang = this.settings ? this.settings.language : "zh";
    const dict = I18N[lang] || I18N.zh;
    let text = dict[key] || key;
    if (params) {
      for (const k of Object.keys(params)) {
        text = text.replace(new RegExp("\\{" + k + "\\}", "g"), params[k]);
      }
    }
    return text;
  }

  async onload(): Promise<void> {
    await this.loadSettings();
    await this.migrateLegacyHotkeys();
    this.registerCommands();
    this.addSettingTab(new CodeBlockSettingTab(this.app, this));
  }

  onunload(): void {
    // 立即落盘待写的语言名输入，避免退出时丢输入
    this.flushLangSettings();
  }

  // 语言名输入防抖：停止输入 400ms 后再写盘 + 重注册命令（避免每击键写盘与全量重建）
  debouncedSaveLangSettings(renameFrom?: string, renameTo?: string): void {
    if (renameFrom !== undefined && renameFrom !== renameTo) {
      const fromId = `insert-codeblock-${renameFrom}`;
      const toId = renameTo ? `insert-codeblock-${renameTo}` : "";
      if (renameFrom) this.pendingRenames.set(fromId, toId);
    }
    if (this._langSaveTimer) clearTimeout(this._langSaveTimer);
    this._langSaveTimer = setTimeout(async () => {
      this._langSaveTimer = null;
      await this.saveSettings();
      const renames = this.pendingRenames;
      this.pendingRenames = new Map();
      this.registerCommands(renames);
    }, 400);
  }

  flushLangSettings(): void {
    if (!this._langSaveTimer) return;
    clearTimeout(this._langSaveTimer);
    this._langSaveTimer = null;
    this.saveSettings();
  }

  getEditorForInsert(): Editor | null {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) return null;
    if (typeof view.getMode === "function" && view.getMode() === "preview") {
      new Notice(this.t("notice_reading_mode"), 3000);
      return null;
    }
    return view.editor || null;
  }

  registerCommands(renameMap?: Map<string, string>): void {
    // 1. 选择语言命令（主入口；未配置语言时插入无语言代码块）
    this.addCommand({
      id: "insert-codeblock-pick",
      name: this.t("cmd_insert_pick"),
      callback: () => {
        const editor = this.getEditorForInsert();
        if (!editor) return;
        const langs = this.getLanguages();
        if (langs.length === 0) {
          this.insertCodeBlock(editor, "");
          return;
        }
        new LanguagePickerModal(this.app, langs, (lang: string) => {
          this.insertCodeBlock(editor, lang);
        }).open();
      },
    });

    // 2. 为设置里的每个语言注册独立命令
    //    快捷键由用户在 Obsidian 原生「快捷键」设置页配置（原生 hotkeys.json 持久化）
    const newIds = new Set<string>();
    for (const lang of this.getLanguages()) {
      const id = `insert-codeblock-${lang}`;
      newIds.add(id);
      this.addCommand({
        id,
        name: this.t("cmd_insert_lang", { lang }),
        callback: () => {
          const editor = this.getEditorForInsert();
          if (!editor) return;
          this.insertCodeBlock(editor, lang);
        },
      });
    }

    // 3. 清理失效语言命令，并同步处理原生快捷键：
    //    删除语言 → 清掉绑定；改名 → 把旧绑定迁移到新命令 id，避免“隐身又复活”的孤儿绑定
    const removedIds: string[] = [];
    if (this.langCommandIds) {
      for (const oldId of this.langCommandIds) {
        if (!newIds.has(oldId)) removedIds.push(oldId);
      }
    }
    const hm = (this.app as any).hotkeyManager;
    let hotkeysChanged = false;
    for (const oldId of removedIds) {
      const fullOld = `${PLUGIN_ID}:${oldId}`;
      try {
        const binding =
          hm && typeof hm.getHotkeys === "function" ? hm.getHotkeys(fullOld) : null;
        if (binding && binding.length > 0 && hm && typeof hm.setHotkeys === "function") {
          // 解析连续改名：a→b→c 时沿链找到最终命令 id
          let newId = renameMap ? renameMap.get(oldId) : "";
          const seen = new Set<string>();
          while (newId && renameMap && renameMap.has(newId) && !seen.has(newId)) {
            seen.add(newId);
            newId = renameMap.get(newId);
          }
          if (newId && newIds.has(newId)) {
            const fullNew = `${PLUGIN_ID}:${newId}`;
            const existingNew =
              typeof hm.getHotkeys === "function" ? hm.getHotkeys(fullNew) : null;
            if (!existingNew || existingNew.length === 0) {
              hm.setHotkeys(fullNew, binding);
            }
          }
          if (typeof hm.removeHotkeys === "function") {
            hm.removeHotkeys(fullOld);
          } else {
            hm.setHotkeys(fullOld, []);
          }
          hotkeysChanged = true;
        }
      } catch (e) {
        console.error(`[quick-codeblock] 清理快捷键失败 ${oldId}:`, e);
      }
      try {
        (this.app as any).commands.removeCommand(fullOld);
      } catch (e) {}
    }
    if (hotkeysChanged && hm && typeof hm.save === "function") {
      Promise.resolve(hm.save()).catch((e: any) =>
        console.error("[quick-codeblock] 保存快捷键失败:", e)
      );
    }
    this.langCommandIds = newIds;
  }

  // ================================================================
  //  旧版快捷键迁移（一次性）
  //  旧版把快捷键存 data.json（hotkeyConfigs 数组 / 更旧的 hotkeys 对象）
  //  并在每次 onload 用 setHotkeys 重绑（仅写内存不落盘）。
  //  新版改由 Obsidian 原生 hotkeys.json 持久化：首次加载时把旧值
  //  转写进原生配置（尊重原生已有值），不再写回 data.json。
  // ================================================================
  async migrateLegacyHotkeys(): Promise<void> {
    const list = this.legacyHotkeys || [];
    if (list.length === 0) return;
    const hm = (this.app as any).hotkeyManager;
    if (!hm) return;
    let migrated = 0;
    let failed = 0;
    for (const { lang, hotkey } of list) {
      const fullId = `${PLUGIN_ID}:insert-codeblock-${lang}`;
      try {
        // 原生已有自定义快捷键时尊重原生值，不覆盖
        const existing = typeof hm.getHotkeys === "function" ? hm.getHotkeys(fullId) : null;
        if (existing && existing.length > 0) continue;
        hm.setHotkeys(fullId, [hotkey]);
        migrated++;
      } catch (e) {
        failed++;
        console.error(`[quick-codeblock] 迁移 ${lang} 快捷键失败:`, e);
      }
    }
    // 全部旧条目已落定（迁移成功或原生已有绑定）→ 清理 data.json 旧版死键：
    // 不清理的话，用户删掉迁移来的快捷键后重启会被重新绑回
    if (failed === 0) {
      let persisted = migrated === 0; // 原生已有 = hotkeys.json 早已持久化
      if (migrated > 0 && typeof hm.save === "function") {
        try {
          await Promise.resolve(hm.save());
          persisted = true;
        } catch {
          persisted = false;
        }
      }
      // 仅在原生配置确认落盘后清键；保存失败保留死键下次重试
      if (persisted) await this.saveSettings();
    }
    this.legacyHotkeys = [];
  }

  // ================================================================
  //  核心：插入代码块
  // ================================================================

  // 查找指定行所在的 fenced code block（返回外层栅栏信息；未闭合时 closed=false）
  findEnclosingFence(
    editor: Editor,
    line: number
  ): { char: string; len: number; startLine: number; endLine: number; closed: boolean } | null {
    let open: { char: string; len: number; startLine: number; endLine: number | null } | null = null;
    const lineCount = editor.lineCount();
    for (let i = 0; i < lineCount; i++) {
      const m = editor.getLine(i).match(/^(\s*)(`{3,}|~{3,})(.*)$/);
      if (!m) continue;
      const fence = m[2];
      const info = m[3];
      if (!open) {
        // 反引号栅栏的 info string 里不允许再出现反引号
        if (fence[0] === "`" && info.includes("`")) continue;
        open = { char: fence[0], len: fence.length, startLine: i, endLine: null };
      } else if (fence[0] === open.char && fence.length >= open.len && info.trim() === "") {
        open.endLine = i;
        if (line >= open.startLine && line <= i) {
          return {
            char: open.char,
            len: open.len,
            startLine: open.startLine,
            endLine: i,
            closed: true,
          };
        }
        open = null;
      }
    }
    if (open && line >= open.startLine) {
      return {
        char: open.char,
        len: open.len,
        startLine: open.startLine,
        endLine: lineCount - 1,
        closed: false,
      };
    }
    return null;
  }

  // 选区内容里最长的反引号栅栏长度（用于保证外层包裹不被内容里的栅栏提前闭合）
  maxFenceRun(editor: Editor, fromLine: number, toLine: number): number {
    let max = 0;
    const end = Math.min(toLine, editor.lineCount() - 1);
    for (let i = fromLine; i <= end; i++) {
      const m = editor.getLine(i).match(/^\s*(`{3,})/);
      if (m) max = Math.max(max, m[1].length);
    }
    return max;
  }

  buildFence(lang: string, body: string, fenceLen: number): string {
    const fence = "`".repeat(fenceLen);
    return fence + lang + "\n" + body + "\n" + fence;
  }

  // 在指定代码块的闭合栅栏之后插入新代码块（块内无法真正嵌套渲染，只能放到外层块之后）
  insertAfterFence(
    editor: Editor,
    fence: { char: string; len: number; endLine: number; closed: boolean },
    lang: string,
    body: string
  ): void {
    const fenceLen = Math.max(3, fence.len + 1);
    const block = this.buildFence(lang, body == null ? "" : body, fenceLen);
    const endLine = fence.endLine;
    const endText = editor.getLine(endLine) || "";
    let prefix = "\n\n";
    // 光标所在块尚未闭合：先补一个闭合栅栏，避免新块被吞进外层
    if (!fence.closed) {
      prefix = "\n" + fence.char.repeat(fence.len) + "\n\n";
    }
    // 行号：闭合行 +1 空行 +2 新栅栏 +3 新块内容（未闭合时整体 +1）
    const cursorLine = endLine + (fence.closed ? 3 : 4);
    editor.replaceRange(prefix + block + "\n", { line: endLine, ch: endText.length });
    editor.setCursor({ line: cursorLine, ch: 0 });
  }

  insertCodeBlock(editor: Editor, lang: string): void {
    const selection = editor.getSelection();

    if (selection) {
      // 包裹选中：与无选中路径对齐处理换行——
      // 选区起点同行前有内容 / 终点同行后有内容时补 \n，避免代码栅栏嵌进段落中间导致渲染破损
      const from = editor.getCursor("from");
      const to = editor.getCursor("to");
      const enclosing = this.findEnclosingFence(editor, from.line);
      // 选区终点恰在行首：尾部 \n 只是行分隔符（由包裹重新提供），去掉一个防块内双空行
      let body = selection;
      if (to.ch === 0 && body.endsWith("\n")) body = body.slice(0, -1);

      if (enclosing) {
        // 选区位于代码块内：就地再包一层栅栏会破坏外层结构，改为把选中内容移动到外层块之后
        const fenceLen = Math.max(
          3,
          enclosing.len + 1,
          this.maxFenceRun(editor, from.line, to.line) + 1
        );
        editor.replaceSelection("");
        // 删除后行号可能变化，重新定位外层块
        const after = this.findEnclosingFence(editor, from.line);
        if (after) {
          this.insertAfterFence(editor, after, lang, body);
        } else {
          // 外层结构已被选区破坏，退化为在原位置包裹
          let block = this.buildFence(lang, body, fenceLen);
          if (editor.getLine(from.line).substring(0, from.ch).trim() !== "") {
            block = "\n" + block;
          }
          editor.replaceRange(block, { line: from.line, ch: from.ch });
        }
        return;
      }

      // 不在代码块内：按选区内容的最大栅栏 +1 选择外层栅栏，避免被内部栅栏提前闭合
      const fenceLen = Math.max(3, this.maxFenceRun(editor, from.line, to.line) + 1);
      const beforeText = editor.getLine(from.line).substring(0, from.ch);
      const afterText = editor.getLine(to.line).substring(to.ch);
      let block = this.buildFence(lang, body, fenceLen);
      if (beforeText.trim() !== "") block = "\n" + block;
      if (afterText.trim() !== "") block = block + "\n";
      editor.replaceSelection(block);
      return;
    }

    const cursor = editor.getCursor();
    const enclosing = this.findEnclosingFence(editor, cursor.line);
    if (enclosing) {
      // 光标在代码块内：新块插入到外层块之后，保证新块可渲染且不打乱外层内容
      this.insertAfterFence(editor, enclosing, lang, "");
      return;
    }

    const line = editor.getLine(cursor.line);
    const beforeCursor = line.substring(0, cursor.ch);
    const afterCursor = line.substring(cursor.ch);

    let block = this.buildFence(lang, "", 3);
    if (beforeCursor.trim() !== "") block = "\n" + block;
    if (afterCursor.trim() !== "") block = block + "\n";

    editor.replaceSelection(block);

    const newCursor = editor.getCursor();
    const targetLine = afterCursor.trim() !== "" ? newCursor.line - 2 : newCursor.line - 1;
    editor.setCursor({ line: targetLine, ch: 0 });
  }

  // 语言列表：去空白、去空、去重（保持顺序）
  getLanguages(): string[] {
    const langs = this.settings.langs || [];
    const normalized: string[] = [];
    for (const s of langs) {
      const t = String(s == null ? "" : s).trim();
      if (t && !normalized.includes(t)) normalized.push(t);
    }
    return normalized;
  }

  async loadSettings(): Promise<void> {
    const data = ((await this.loadData()) || {}) as Record<string, any>;
    let langs: string[];
    // 是否显式配置过语言（全新安装 data 为空对象, 不显式配置）
    const hasExplicitLangs = Array.isArray(data.langs);
    if (hasExplicitLangs) {
      // 新版字段：即使为空数组也尊重（用户可能有意清空所有语言）
      langs = data.langs as string[];
    } else {
      // 旧版数据：从 languages 字符串 / defaultLanguage 合并
      langs = [];
      if (typeof data.languages === "string") {
        for (const s of data.languages.split(/[\n,，]/)) langs.push(s);
      }
      if (typeof data.defaultLanguage === "string") langs.push(data.defaultLanguage);
    }
    // 旧版自定义快捷键（hotkeyConfigs 数组 / 更旧的 hotkeys 对象）→ 迁移源，语言并入 langs
    this.legacyHotkeys = [];
    const legacyEntries: LegacyHotkeyBinding[] = Array.isArray(data.hotkeyConfigs)
      ? (data.hotkeyConfigs as any[])
          .filter((c: any) => c && c.lang && c.hotkey)
          .map((c: any) => ({ lang: c.lang as string, hotkey: c.hotkey }))
      : data.hotkeys && typeof data.hotkeys === "object"
        ? Object.entries(data.hotkeys as Record<string, any>)
            .filter(([, h]) => h)
            .map(([lang, hotkey]) => ({ lang, hotkey }))
        : [];
    for (const entry of legacyEntries) {
      if (!Array.isArray(data.langs)) langs.push(entry.lang);
      this.legacyHotkeys.push(entry);
    }
    // 归一化：去空白、去空、去重（保持顺序）
    const normalized: string[] = [];
    for (const s of langs) {
      const t = String(s == null ? "" : s).trim();
      if (t && !normalized.includes(t)) normalized.push(t);
    }
    // 全新安装 / 旧版迁移后为空 → 回退默认四语言（显式清空的不动）
    if (!hasExplicitLangs && normalized.length === 0) {
      normalized.push(...DEFAULT_SETTINGS.langs);
    }
    this.settings = {
      langs: normalized,
      language: data.language === "en" ? "en" : "zh",
    };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}

// ================================================================
//  语言选择 Modal
// ================================================================
class LanguagePickerModal extends Modal {
  private languages: string[];
  private onChoose: (lang: string) => void;

  constructor(app: App, languages: string[], onChoose: (lang: string) => void) {
    super(app);
    this.languages = languages;
    this.onChoose = onChoose;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("qcb-picker");
    const plugin = (this.app as any).plugins.plugins[PLUGIN_ID] as QuickCodeBlockPlugin;
    contentEl.createEl("h2", { text: plugin.t("modal_pick_title") });
    const grid = contentEl.createEl("div", { cls: "qcb-lang-grid" });
    for (const lang of this.languages) {
      const item = grid.createEl("div", { cls: "qcb-lang-item", text: lang });
      item.addEventListener("click", () => {
        this.onChoose(lang);
        this.close();
      });
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

// ================================================================
//  设置面板
// ================================================================
class CodeBlockSettingTab extends PluginSettingTab {
  plugin: QuickCodeBlockPlugin;

  constructor(app: App, plugin: QuickCodeBlockPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  // i18n helper —— 委托给 plugin
  t(key: string, params?: Record<string, string>): string {
    return this.plugin.t(key, params);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    // 标准头（官方要求 setHeading，禁止直接创建 h2/h3）
    new Setting(containerEl).setName(this.t("setting_title")).setHeading();
    containerEl.createDiv({ cls: "qcb-desc", text: this.t("setting_header_desc") });

    // ---- 界面语言切换器（顶部）----
    new Setting(containerEl)
      .setName(this.t("setting_language"))
      .setDesc(this.t("setting_language_desc"))
      .addDropdown((dropdown) =>
        dropdown
          .addOption("zh", this.t("lang_zh"))
          .addOption("en", this.t("lang_en"))
          .setValue(this.plugin.settings.language)
          .onChange(async (value) => {
            this.plugin.settings.language = value as "zh" | "en";
            await this.plugin.saveSettings();
            // 重新注册命令（使命令名跟随语言）
            this.plugin.registerCommands();
            // 重新渲染设置面板
            this.display();
          })
      );

    containerEl.createEl("hr", { cls: "qcb-divider" });

    // ---- 快捷键设置：+ 添加语言，每条 = 语言名输入 + 打开设置快捷键 + 删除 ----
    new Setting(containerEl)
      .setName(this.t("sec_hotkeys"))
      .setDesc(this.t("hotkeys_desc"))
      .addExtraButton((btn) =>
        btn
          .setIcon("plus")
          .setTooltip(this.t("btn_add_lang"))
          .onClick(async () => {
            this.plugin.settings.langs.push("");
            await this.plugin.saveSettings();
            this.display();
          })
      );

    const langs = this.plugin.settings.langs;
    if (langs.length === 0) {
      containerEl.createEl("p", { cls: "qcb-desc", text: this.t("hotkeys_empty") });
    }
    for (let i = 0; i < langs.length; i++) {
      this.createLangEntry(i);
    }

    containerEl.createEl("hr", { cls: "qcb-divider" });

    // ---- GitHub 使用文档 ----
    new Setting(containerEl)
      .setName(this.t("setting_docs"))
      .setDesc(this.t("setting_docs_desc"))
      .addButton((btn) =>
        btn.setButtonText(this.t("btn_github")).onClick(() => {
          window.open(GITHUB_URL, "_blank");
        })
      );

    containerEl.createEl("hr", { cls: "qcb-divider" });

    // ---- 重置（保留界面语言）----
    new Setting(containerEl)
      .setName(this.t("setting_reset"))
      .setDesc(this.t("setting_reset_desc"))
      .addButton((btn) =>
        btn
          .setButtonText(this.t("btn_reset"))
          .setWarning()
          .onClick(async () => {
            const savedLang = this.plugin.settings.language;
            this.plugin.settings = {
              langs: DEFAULT_SETTINGS.langs.slice(),
              language: savedLang,
            };
            await this.plugin.saveSettings();
            // 重新注册命令（命令名跟随语言）
            this.plugin.registerCommands();
            this.display();
            new Notice(this.t("notice_reset"), 2000);
          })
      );
  }

  // 单条语言配置：语言名输入框 + 「打开设置快捷键」按钮 + 删除按钮
  private createLangEntry(index: number): void {
    const plugin = this.plugin;
    let textComp: TextComponent | null = null;

    const setting = new Setting(this.containerEl);

    // 语言名输入：变更即保存，并注册/刷新对应独立命令
    setting.addText((text) => {
      textComp = text;
      text
        .setPlaceholder(this.t("lang_placeholder"))
        .setValue(plugin.settings.langs[index] || "");
      text.inputEl.addClass("qcb-lang-input");
      text.onChange(async (value) => {
        const prev = (plugin.settings.langs[index] || "").trim();
        const v = value.trim();
        plugin.settings.langs[index] = v;
        // 防抖写盘；停止输入后统一重注册（空值不注册，diff 同时清掉对应旧命令与快捷键）
        plugin.debouncedSaveLangSettings(prev, v);
      });
    });

    // 打开设置快捷键：完整搜索「插件名: 命令名」定位到该语言命令
    setting.addButton((btn) =>
      btn.setButtonText(this.t("btn_open_hotkey")).onClick(() => {
        const lang = ((textComp && textComp.inputEl.value) || plugin.settings.langs[index] || "").trim();
        if (!lang) {
          new Notice(this.t("notice_lang_empty"), 3000);
          return;
        }
        const query = `${plugin.manifest.name}: ${this.t("cmd_insert_lang", { lang })}`;
        const ok = openHotkeysSettings(this.app, query);
        if (ok) {
          new Notice(this.t("notice_hotkeys_located", { name: query }), 6000);
        } else {
          new Notice(this.t("notice_hotkeys_open_failed"), 6000);
        }
      })
    );

    // 删除此语言
    setting.addExtraButton((btn) =>
      btn
        .setIcon("trash")
        .setTooltip(this.t("btn_delete_lang"))
        .onClick(async () => {
          plugin.settings.langs.splice(index, 1);
          await plugin.saveSettings();
          // 立即重注册，diff 清掉被删语言的命令（否则旧命令仍可触发）
          plugin.registerCommands();
          this.display();
        })
    );
  }
}
