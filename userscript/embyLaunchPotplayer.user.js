// ==UserScript==
// @name         Jellyfin External Player · STRM
// @name:en      Jellyfin External Player · STRM
// @name:zh      Jellyfin 外部播放器 · STRM
// @name:zh-CN   Jellyfin 外部播放器 · STRM
// @namespace    http://tampermonkey.net/
// @version      1.2.9
// @description  Launch external players from Jellyfin with STRM direct play and IINA subtitle bridging; also supports Emby.
// @description:zh-CN 从 Jellyfin 唤起外部播放器，支持 STRM 直连、IINA 外挂字幕桥接，兼容 Emby。
// @description:en Launch external players from Jellyfin with STRM direct play and IINA subtitle bridging; also supports Emby.
// @license      MIT
// @author       @bpking (original) / @godmiracle (STRM adaptation and maintenance)
// @github       https://github.com/godmiracle/iina-jellyfin-companion
// @source       https://github.com/bpking1/embyExternalUrl
// @match        *://*/web/index.html
// @match        *://*/web/
// @match        *://*/web/*
// @match        *://*/web
// @run-at       document-idle
// @grant        none
// @downloadURL  https://raw.githubusercontent.com/godmiracle/iina-jellyfin-companion/main/userscript/embyLaunchPotplayer.user.js
// @updateURL    https://raw.githubusercontent.com/godmiracle/iina-jellyfin-companion/main/userscript/embyLaunchPotplayer.user.js
// @homepageURL  https://github.com/godmiracle/iina-jellyfin-companion
// @supportURL   https://github.com/godmiracle/iina-jellyfin-companion/issues
// ==/UserScript==

/*
 * Formerly embyLaunchPotplayer.
 * Original script: @bpking — https://github.com/bpking1/embyExternalUrl
 * STRM adaptation and maintenance: @godmiracle — https://github.com/godmiracle/iina-jellyfin-companion
 *
 * MIT License
 *
 * Copyright (c) 2022 jerry1119
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

(function () {
    'use strict';
    const iconConfig = {
        // Icon source, choose one of the following three, comment to leave only one, 3 has the highest priority
        // 1.add icons from jsdelivr, network
        baseUrl: "https://emby-external-url.7o7o.cc/embyWebAddExternalUrl/icons",
        // baseUrl: "https://fastly.jsdelivr.net/gh/bpking1/embyExternalUrl@main/embyWebAddExternalUrl/icons",
        // 2.server local icons, same as /emby-server/system/dashboard-ui/icons
        // baseUrl: "icons",
        // 3.add icons from Base64, script inner, this script size 22.5KB to 74KB,
        // Copy the content of ./iconsExt.js to getIconsExt in this script
        // Remove the last few redundant custom switches
    };
    // When enabled, modify direct streaming links to real file names for third-party player friendly display and matching,
    // Default disabled, strongly depends on nginx-emby2Alist location two rewrite, if original link playback fails, please disable this option
    const useRealFileName = false;
    // The following are internal use variables, please do not change
    let isEmby = "";
    const mark = "embyLaunchPotplayer";
    const playBtnsWrapperId = "ExternalPlayersBtns";
    const lsKeys = {
        iconOnly: `${mark}-iconOnly`,
        players: `${mark}-players-v1`,
        notCurrentPot: `${mark}-notCurrentPot`,
        strmDirect: `${mark}-strmDirect`,
        autoSubtitle: `${mark}-autoSubtitle`,
        iinaBridgePair: `${mark}-iinaBridgePair-v1`,
        iinaBridgeEnabled: `${mark}-iinaBridgeEnabled`,
    };
    const OS = {
        isAndroid: () => /android/i.test(navigator.userAgent),
        isIOS: () => /iPad|iPhone|iPod/i.test(navigator.userAgent),
        isMacOS: () => /Macintosh|MacIntel/i.test(navigator.userAgent),
        isApple: () => OS.isMacOS() || OS.isIOS(),
        isWindows: () => /compatible|Windows/i.test(navigator.userAgent),
        isMobile: () => OS.isAndroid() || OS.isIOS(),
        isUbuntu: () => /Ubuntu/i.test(navigator.userAgent),
        // isAndroidEmbyNoisyX: () => OS.isAndroid() && ApiClient.appVersion().includes('-'),
        // isEmbyNoisyX: () => ApiClient.appVersion().includes('-'),
        isOthers: () => Object.entries(OS).filter(([key, val]) => key !== 'isOthers').every(([key, val]) => !val()),
    };
    const playBtns = [
        { id: "embyPot", title: "Potplayer", iconId: "icon-PotPlayer"
            , onClick: embyPot, osCheck: [OS.isWindows], },
        { id: "embyVlc", title: "VLC", iconId: "icon-VLC", onClick: embyVlc, },
        { id: "embyIINA", title: "IINA", iconId: "icon-IINA"
            , onClick: embyIINA, osCheck: [OS.isMacOS], },
        { id: "embyMovistPro", title: "Movist Pro", iconId: "icon-MovistPro",
            onClick: embyMovistPro, osCheck: [OS.isMacOS] },
        { id: "embyNPlayer", title: "NPlayer", iconId: "icon-NPlayer", onClick: embyNPlayer, },
        { id: "embyMX", title: "MXPlayer", iconId: "icon-MXPlayer"
            , onClick: embyMX, osCheck: [OS.isAndroid], },
        { id: "embyMXPro", title: "MXPlayerPro", iconId: "icon-MXPlayerPro"
            , onClick: embyMXPro, osCheck: [OS.isAndroid], },
        { id: "embyInfuse", title: "Infuse", iconId: "icon-infuse"
            , onClick: embyInfuse, osCheck: [OS.isApple], },
        { id: "embyStellarPlayer", title: "Stellar Player", iconId: "icon-StellarPlayer"
            , onClick: embyStellarPlayer, osCheck: [OS.isWindows, OS.isMacOS, OS.isAndroid], },
        { id: "embyMPV", title: "MPV", iconId: "icon-MPV", onClick: embyMPV, },
        { id: "embyDDPlay", title: "DanDan Play", iconId: "icon-DDPlay"
            , onClick: embyDDPlay, osCheck: [OS.isWindows, OS.isAndroid], },
        { id: "embyFileball", title: "Fileball", iconId: "icon-Fileball"
            , onClick: embyFileball, osCheck: [OS.isApple], },
        { id: "embyOmniPlayer", title: "OmniPlayer", iconId: "icon-OmniPlayer"
            , onClick: embyOmniPlayer, osCheck: [OS.isMacOS], },
        { id: "embyFigPlayer", title: "FigPlayer", iconId: "icon-FigPlayer"
            , onClick: embyFigPlayer, osCheck: [OS.isMacOS], },
        { id: "embySenPlayer", title: "SenPlayer", iconId: "icon-SenPlayer"
            , onClick: embySenPlayer, osCheck: [OS.isApple], },
        { id: "embyCopyUrl", title: "Copy Stream URL", iconId: "icon-Copy", onClick: embyCopyUrl, },
    ];
    const fileNameReg = /.*[\\/]|(\?.*)?$/g;
    const selectors = {
        // Detail page rating, release date information bar
        embyMediaInfoDiv: "div[is='emby-scroller']:not(.hide) .mediaInfo:not(.hide)",
        jellfinMediaInfoDiv: ".itemMiscInfo-primary:not(.hide)",
        // Live TV detail page create recording button
        embyBtnManualRecording: "div[is='emby-scroller']:not(.hide) .btnManualRecording:not(.hide)",
        // Live TV detail page stop recording button
        jellfinBtnCancelTimer: ".btnCancelTimer:not(.hide)",
        // Detail page play/favorite button row
        embyMainDetailButtons: "div[is='emby-scroller']:not(.hide) .mainDetailButtons",
        jellfinMainDetailButtons: "div.itemDetailPage:not(.hide) div.detailPagePrimaryContainer",
        // Detail page subtitle selection dropdown
        selectSubtitles: "div[is='emby-scroller']:not(.hide) select.selectSubtitles",
        // Detail page multi-version selection dropdown
        selectSource: "div[is='emby-scroller']:not(.hide) select.selectSource:not([disabled])",
    };

    const availablePlayers = playBtns.filter(btn => btn.id !== "embyCopyUrl");
    const settingsId = "ExternalPlayersSettings";
    const styleId = "ExternalPlayersCompactStyle";
    function defaultPlayers() {
        if (OS.isIOS()) return ["embySenPlayer", "embyInfuse"];
        if (OS.isAndroid()) return ["embyVlc", "embyMX"];
        if (OS.isMacOS()) return ["embyIINA", "embySenPlayer"];
        if (OS.isWindows()) return ["embyPot", "embyVlc"];
        return ["embyVlc", "embyMPV"];
    }
    function normalizePlayers(ids) {
        if (!Array.isArray(ids)) return defaultPlayers();
        const valid = [...new Set(ids)].filter(id => availablePlayers.some(btn => btn.id === id));
        return valid.length ? valid : defaultPlayers();
    }
    function selectedPlayers() {
        try { return normalizePlayers(JSON.parse(localStorage.getItem(lsKeys.players) || "null")); }
        catch { return defaultPlayers(); }
    }
    function ensureStyles() {
        if (document.getElementById(styleId)) return;
        const style = document.createElement("style");
        style.id = styleId;
        style.textContent = `
            #ExternalPlayersBtns {display:inline-flex!important;flex:0 1 auto!important;align-self:center;align-items:center;flex-wrap:wrap;gap:6px;margin:6px 0 6px 8px;min-width:0;max-width:100%;box-sizing:border-box;color:inherit;vertical-align:middle}
            /* Emby's native action container has its own flex ordering.
               Mount inside it, on a dedicated row, so track selectors and
               native playback buttons retain their original visual order. */
            .mainDetailButtons:has(> #ExternalPlayersBtns[data-platform="emby"]) {flex-wrap:wrap!important}
            #ExternalPlayersBtns[data-platform="emby"] {display:flex!important;flex:0 0 auto!important;width:100%!important;max-width:100%!important;grid-column:1/-1;order:999!important;align-self:stretch!important;justify-content:flex-start!important;text-align:left;margin:8px 0 0!important}
            #ExternalPlayersBtns .ep-button {display:inline-flex!important;justify-content:center;align-items:center;gap:7px;min-width:0;height:38px;min-height:38px;padding:0 11px;box-sizing:border-box;border:1px solid rgba(255,255,255,.19);border-radius:8px;background:rgba(128,128,128,.12);color:inherit;font-family:inherit;font-size:13px;font-weight:500;line-height:1.2;letter-spacing:normal;text-transform:none;white-space:nowrap;cursor:pointer;box-shadow:none}
            #ExternalPlayersBtns .ep-button:hover,#ExternalPlayersBtns .ep-button:focus-visible{background:rgba(128,128,128,.28);border-color:rgba(255,255,255,.42)}
            #ExternalPlayersBtns .ep-button:disabled{opacity:.55;cursor:wait}
            #ExternalPlayersBtns .ep-icon,#ExternalPlayersSettings .ep-icon{display:inline-block;width:20px;height:20px;flex:none;background-size:contain;background-position:center;background-repeat:no-repeat}
            #ExternalPlayersBtns .ep-gear{width:36px;padding:0;border-color:transparent;background:transparent}
            #ExternalPlayersBtns .ep-gear .material-icons{font-size:21px;line-height:1}
            #ExternalPlayersSettings {position:fixed!important;inset:50% auto auto 50%!important;transform:translate(-50%,-50%)!important;margin:0!important;width:min(490px,calc(100vw - 28px));max-height:calc(100vh - 30px);padding:0;overflow:auto;box-sizing:border-box;background:#202329;color:#f4f4f4;border:1px solid #444951;border-radius:15px;box-shadow:0 16px 70px #0008;font:14px/1.45 system-ui,-apple-system,sans-serif;z-index:2147483647}
            #ExternalPlayersSettings::backdrop{background:#0008;backdrop-filter:blur(3px)}
            #ExternalPlayersSettings .ep-content{padding:20px;box-sizing:border-box}
            #ExternalPlayersSettings .ep-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px}
            #ExternalPlayersSettings h2{font-size:19px;line-height:1.3;font-weight:650;margin:0;color:inherit}
            #ExternalPlayersSettings .ep-muted{color:#a7adb7;font-size:12px;margin:0 0 13px}
            #ExternalPlayersSettings .ep-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin-bottom:14px}
            #ExternalPlayersSettings .ep-choice{display:flex;align-items:center;gap:7px;padding:9px 8px;min-width:0;border:1px solid #3c4149;border-radius:8px;background:#2a2e36;cursor:pointer;box-sizing:border-box}
            #ExternalPlayersSettings .ep-choice:has(input:checked){border-color:#68b9ef;background:#203c50}
            #ExternalPlayersSettings .ep-choice span:not(.ep-icon){font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}
            #ExternalPlayersSettings .ep-choice input,#ExternalPlayersSettings .ep-toggle input{accent-color:#34a8e8;width:15px;height:15px;margin:0 0 0 auto;flex:none;cursor:pointer}
            #ExternalPlayersSettings .ep-divider{border:0;border-top:1px solid #3e434d;margin:14px 0}
            #ExternalPlayersSettings .ep-toggle{display:flex;align-items:center;gap:14px;padding:8px 0;cursor:pointer}
            #ExternalPlayersSettings .ep-toggle small{display:block;font-size:11px;color:#a7adb7}
            #ExternalPlayersSettings .ep-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:14px}
            #ExternalPlayersSettings button{border:1px solid #484e58;border-radius:7px;background:#323842;color:#f4f4f4;padding:8px 11px;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap;text-transform:none;box-shadow:none}
            #ExternalPlayersSettings button:hover{background:#434a56}
            #ExternalPlayersSettings button.ep-primary{background:#1688c8;border-color:#1688c8;color:white;font-weight:600}
            #ExternalPlayersSettings button.ep-primary:hover{background:#229bdc}
            #ExternalPlayersSettings button.ep-primary:disabled{opacity:.45;cursor:not-allowed}
            #ExternalPlayersSettings button.ep-close{background:transparent;border:none;padding:3px 8px;font-size:24px;line-height:1}
            #ExternalPlayersSettings .ep-footer-actions{display:flex;gap:7px}
            #ExternalPlayersSettings .ep-notice{color:#eeb679;font-size:11px;margin:6px 0 0}
            @media(max-width:460px){#ExternalPlayersBtns{margin-left:0;gap:4px}#ExternalPlayersBtns .ep-button{padding:0 8px;height:34px;min-height:34px;font-size:12px}#ExternalPlayersSettings .ep-content{padding:15px}#ExternalPlayersSettings .ep-choice{padding:7px 5px;gap:4px}}
        `;
        document.head.append(style);
    }
    function element(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text != null) el.textContent = text;
        return el;
    }
    function icon(btn) {
        const el = element("span", "ep-icon");
        if (btn.id === "embyMovistPro") {
            el.style.cssText = "display:inline-flex;align-items:center;justify-content:center;background:#4f586b;color:#fff;font-size:14px;border-radius:5px";
            el.textContent = "▶";
        } else {
            el.style.backgroundImage = 'url("' + iconConfig.baseUrl + '/' + btn.iconId + '.webp")';
        }
        el.setAttribute("aria-hidden","true");
        return el;
    }
    function button(label, className) {
        const el = element("button", className, label);
        el.type = "button";
        return el;
    }
    function bindAction(el, fn) {
        el.addEventListener("click", async event => {
            if (el.disabled) return;
            el.disabled = true;
            try { await fn.call(el,event); }
            catch (error) {
                console.warn("[External Players]",error.message);
                alert("外部播放器：" + error.message);
            } finally { el.disabled = false; }
        });
    }
    function closeSettings() {
        const dialog = document.getElementById(settingsId);
        if (dialog?.open) dialog.close();
        dialog?.remove();
    }
    function openSettings() {
        if (document.getElementById(settingsId)) return;
        ensureStyles();
        const opener = document.activeElement;
        const dialog = element("dialog");
        dialog.id = settingsId;
        dialog.dataset.itemKey = routeKey();
        dialog.setAttribute("aria-labelledby","ep-settings-title");
        const body = element("div","ep-content");
        const head = element("div","ep-head");
        const title = element("h2",null,"外部播放器");
        title.id = "ep-settings-title";
        const close = button("×","ep-close");
        close.setAttribute("aria-label","关闭设置");
        close.onclick = closeSettings;
        head.append(title,close);
        const info = element("p","ep-muted");
        const list = element("div","ep-list");
        let draft = selectedPlayers().slice();
        const choices = new Map();
        const players = [...availablePlayers].sort((a,b) =>
            Number(compatible(b)) - Number(compatible(a)));
        for (const player of players) {
            const row = element("label","ep-choice");
            const label = element("span",null,player.title);
            const check = element("input");
            check.type = "checkbox";
            check.checked = draft.includes(player.id);
            if (!compatible(player)) {
                row.title = "该播放器可能不支持当前系统";
                label.style.opacity = ".68";
            }
            check.onchange = () => {
                draft = check.checked ? [...draft, player.id] : draft.filter(id => id !== player.id);
                refresh();
            };
            row.append(icon(player),label,check);
            list.append(row);
            choices.set(player.id,check);
        }
        function compatible(player) {
            return !player.osCheck || player.osCheck.some(fn => fn());
        }
        function toggle(label,desc,key) {
            const row = element("label","ep-toggle");
            const text = element("span",null,label);
            if (desc) text.append(element("small",null,desc));
            const check = element("input");
            check.type = "checkbox";
            check.checked = localStorage.getItem(key) === "1";
            row.append(text,check);
            return {row,check,key};
        }
        const direct = toggle("STRM 直连","优先使用媒体源提供的原始 HTTP 链接；不可直连时回退到服务器播放接口",lsKeys.strmDirect);
        const autoSub = toggle("自动匹配外挂字幕","网页未选中字幕时优先匹配中文外挂字幕；关闭后遵循网页选择",lsKeys.autoSubtitle);
        autoSub.check.checked = localStorage.getItem(lsKeys.autoSubtitle) !== "0";
        const iconOnly = toggle("仅显示图标",null,lsKeys.iconOnly);
        const pot = toggle("PotPlayer 多实例",null,lsKeys.notCurrentPot);
        const reset = button("恢复默认");
        const save = button("保存","ep-primary");
        const copy = button(null);
        const copyLabel = element("span","button-text","复制播放链接");
        copy.append(copyLabel);
        bindAction(copy,embyCopyUrl);
        const copySub = button("复制字幕链接");
        bindAction(copySub, async function () {
            const {subUrl} = await getEmbyMediaInfo();
            if (!subUrl) throw Error("未找到已选中的外挂字幕，请检查网页字幕选项或扫描媒体库。");
            if (!await writeClipboard(subUrl)) throw Error("复制字幕链接失败");
            this.textContent = "已复制字幕链接";
            setTimeout(() => { this.textContent = "复制字幕链接"; }, 1600);
        });
        const downloadSub = button("下载字幕");
        bindAction(downloadSub, async function () {
            const {subUrl} = await getEmbyMediaInfo();
            if (!subUrl) throw Error("未找到已选中的外挂字幕，请检查网页字幕选项或扫描媒体库。");
            const res = await fetch(subUrl, {credentials:"same-origin", redirect:"error"});
            if (!res.ok) throw Error("读取字幕失败：HTTP " + res.status);
            const ext = new URL(subUrl).pathname.match(/\.([a-z0-9]+)$/i)?.[1] || "srt";
            const objectUrl = URL.createObjectURL(await res.blob());
            const a = document.createElement("a");
            a.href = objectUrl;
            a.download = "subtitle." + ext;
            document.body.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
        });
        const testSub = button("检测字幕");
        bindAction(testSub, async function () {
            const {subUrl} = await getEmbyMediaInfo();
            if (!subUrl) throw Error("没有匹配到外挂字幕。检查网页的字幕选择，或开启自动匹配外挂字幕后保存。");
            const res = await fetch(subUrl, {credentials:"same-origin", redirect:"error"});
            const type = res.headers.get("Content-Type") || "未知类型";
            if (!res.ok) throw Error("字幕接口 HTTP " + res.status);
            const blob = await res.blob();
            if (!blob.size || /text\/html|application\/json/i.test(type)) throw Error("字幕接口响应不是有效字幕文件（" + type + "）");
            const ext = new URL(subUrl).pathname.split(".").pop();
            alert("字幕接口可访问\n格式：" + ext.toUpperCase() + "\n大小：" + blob.size + " 字节\n若外部播放器仍没有字幕，需检查播放器的 URL Scheme 支持。");
        });
        const testRoute = button("检测播放线路");
        testRoute.hidden = !isEmby;
        bindAction(testRoute, async function () {
            const media = await getEmbyMediaInfo();
            const mode = media.routeMode === "direct" ? "原始 HTTP(S) 直连" : "Emby 服务器播放接口";
            const host = new URL(media.streamUrl).host;
            alert("播放线路：" + mode + "\n目标主机：" + host + "\n原因：" + media.routeReason +
                "\n此检测仅解析当前已保存设置与媒体源，不请求视频、不跟随 302。实际能否播放以外部播放器为准。");
        });
        const iinaBridge = toggle("IINA STRM 字幕桥接","配套安装 Jellyfin Companion · STRM 并完成配对后开启",lsKeys.iinaBridgeEnabled);
        const copyPair = button("复制 IINA 配对配置");
        bindAction(copyPair, async function () {
            if (isEmby) throw Error("该配对功能仅支持 Jellyfin");
            const auth = getJellyfinAuth();
            const config = JSON.stringify({ serverBase:pageBase,apiKey:auth.token,pair:ensureIinaPair() });
            if (!await writeClipboard(config)) throw Error("复制失败");
            // A user-initiated copy of the active Jellyfin token for the local IINA plugin.
            this.textContent = "已复制配置";
            setTimeout(() => { this.textContent = "复制 IINA 配对配置"; }, 2000);
        });
        const notice = element("p","ep-notice");
        function refresh() {
            info.textContent = "已选择 " + draft.length + " 个播放器 · 默认 2 个";
            save.disabled = draft.length === 0;
            notice.textContent = draft.length === 0 ? "请至少选择一个播放器。" : "";
            notice.hidden = !!draft.length;
            for (const [id,check] of choices) check.checked = draft.includes(id);
            const showIina = draft.includes("embyIINA") && !isEmby;
            iinaBridge.row.hidden = !showIina;
            iinaBridge.row.style.display = showIina ? "flex" : "none";
            copyPair.hidden = !showIina;
            pot.row.hidden = !draft.includes("embyPot");
            pot.row.style.display = draft.includes("embyPot") ? "flex" : "none";
        }
        reset.onclick = () => { draft = defaultPlayers(); refresh(); };
        save.onclick = () => {
            if (!draft.length) return;
            localStorage.setItem(lsKeys.players,JSON.stringify(normalizePlayers(draft)));
            for (const {key,check} of [direct,autoSub,iconOnly,pot,iinaBridge]) localStorage.setItem(key,check.checked ? "1" : "0");
            closeSettings();
            init();
            document.querySelector("#" + playBtnsWrapperId + " .ep-gear")?.focus();
        };
        const footer = element("div","ep-footer");
        const actions = element("div","ep-footer-actions");
        actions.append(reset,save);
        const links = element("div","ep-footer-actions");
        links.style.flexWrap = "wrap";
        links.append(copy,copySub,downloadSub,testSub,testRoute,copyPair);
        footer.append(links,actions);
        body.append(head,info,list,notice,element("hr","ep-divider"),direct.row,autoSub.row,iconOnly.row,pot.row,iinaBridge.row,footer);
        dialog.append(body);
        dialog.addEventListener("click",event => { if (event.target === dialog) closeSettings(); });
        dialog.addEventListener("close",() => { dialog.remove(); if (opener?.isConnected) opener.focus(); });
        document.body.append(dialog);
        refresh();
        dialog.showModal();
    }
    function mountPlayerToolbar(anchor, wrapper, emby) {
        wrapper.dataset.platform = emby ? "emby" : "jellyfin";
        if (emby) {
            // Follow the native playback buttons rather than the surrounding
            // detail container (which can reorder its flex/grid children).
            anchor.append(wrapper);
        } else {
            anchor.insertAdjacentElement("afterend", wrapper);
        }
    }
    function toolbarPositionCurrent(anchor, wrapper, emby) {
        if (wrapper.dataset.platform !== (emby ? "emby" : "jellyfin")) return false;
        return !emby || (wrapper.parentElement === anchor && anchor.lastElementChild === wrapper);
    }
    function init() {
        const mainDetailButtons = findDetailAnchor();
        if (!mainDetailButtons) return;
        document.getElementById(playBtnsWrapperId)?.remove();
        ensureStyles();
        const wrapper = element("div");
        wrapper.id = playBtnsWrapperId;
        wrapper.dataset.itemKey = routeKey();
        wrapper.setAttribute("role","group");
        wrapper.setAttribute("aria-label","外部播放器");
        const iconsOnly = localStorage.getItem(lsKeys.iconOnly) === "1";
        for (const id of selectedPlayers()) {
            const player = availablePlayers.find(btn => btn.id === id);
            if (!player) continue;
            const el = button(null,"ep-button");
            el.id = player.id;
            el.title = "使用 " + player.title + " 播放";
            el.setAttribute("aria-label",el.title);
            el.append(icon(player));
            if (!iconsOnly) el.append(element("span","button-text",player.title));
            bindAction(el,player.onClick);
            wrapper.append(el);
        }
        const gear = button(null,"ep-button ep-gear");
        gear.title = "外部播放器设置";
        gear.setAttribute("aria-label",gear.title);
        gear.setAttribute("aria-haspopup","dialog");
        gear.append(element("span","material-icons md-icon","settings"));
        gear.firstElementChild.setAttribute("aria-hidden","true");
        gear.onclick = openSettings;
        wrapper.append(gear);
        mountPlayerToolbar(mainDetailButtons, wrapper, isEmby);
    }

    const pageBase = location.origin + location.pathname.split(/\/web(?:\/|$)/i)[0].replace(/\/$/, "");
    const CLIENTS = () => [window.ApiClient, window.apiClient].filter(Boolean);
    function routeParams() {
        const hash = location.hash.replace(/^#/, "");
        return new URLSearchParams(hash.includes("?") ? hash.split("?").slice(1).join("?") : location.search);
    }
    function routeKey() {
        const hash = location.hash.replace(/^#/, "");
        const path = (hash.split("?")[0] || location.pathname).toLowerCase();
        const id = routeParams().get("id");
        return id && /(?:^|\/)(?:item|itemdetails|details)(?:[./]|$)/i.test(path) ? id : "";
    }
    function storedServers(key) {
        try { return JSON.parse(localStorage.getItem(key) || "{}").Servers || []; }
        catch { return []; }
    }
    function detectServer() {
        const title = document.title || "";
        if (storedServers("jellyfin_credentials").length || /jellyfin/i.test(title)) return false;
        if (storedServers("emby_credentials").length || /emby/i.test(title)) return true;
        if (document.querySelector(".itemDetailPage:not(.hide) .detailPagePrimaryContainer")) return false;
        if (document.querySelector(selectors.embyMainDetailButtons)) return true;
        return null;
    }
    function visible(el) {
        return !!el && !el.closest(".hide,.hidden,[hidden],[aria-hidden='true']") &&
            el.getClientRects().length > 0;
    }
    function findDetailAnchor() {
        if (isEmby) return [...document.querySelectorAll(selectors.embyMainDetailButtons)].find(visible);
        const pages = [...document.querySelectorAll(".itemDetailPage, #itemDetailPage, .itemDetailPageContent")].filter(visible);
        for (const page of pages.reverse()) {
            for (const selector of [".mainDetailButtons", ".detailButtons", ".detailPagePrimaryContainer"]) {
                const anchor = [...page.querySelectorAll(selector)].find(el => el.id !== playBtnsWrapperId && !el.closest("#" + playBtnsWrapperId) && visible(el));
                if (anchor) return anchor;
            }
        }
        return null;
    }
    function getJellyfinAuth() {
        const serverId = routeParams().get("serverId") || routeParams().get("serverid");
        const normalize = value => String(value || "").replace(/\/$/, "");
        for (const client of CLIENTS()) {
            try {
                const info = client._serverInfo || {};
                const base = normalize(client.serverAddress?.() || client._serverAddress || pageBase);
                const token = client.accessToken?.() || info.AccessToken;
                const user = client.getCurrentUserId?.() || info.UserId;
                if (token && user && base === pageBase && (!serverId || !info.Id || info.Id.toLowerCase() === serverId.toLowerCase())) {
                    return { token, user, device: client.deviceId?.() || client._deviceId || "external-player-web" };
                }
            } catch {}
        }
        const servers = storedServers("jellyfin_credentials");
        const server = servers.find(x => serverId && String(x.Id).toLowerCase() === serverId.toLowerCase()) ||
            servers.find(x => [x.ManualAddress, x.LocalAddress, x.RemoteAddress, x.Address].some(a => normalize(a) === pageBase)) ||
            (servers.length === 1 ? servers[0] : null);
        if (!server?.AccessToken || !server?.UserId) throw Error("无法读取 Jellyfin 登录凭证，请重新登录网页端");
        return { token: server.AccessToken, user: server.UserId, device: server.DeviceId || "external-player-web" };
    }
    async function jfRequest(path, params, auth) {
        const url = new URL(pageBase + path);
        Object.entries(params || {}).forEach(([k,v]) => { if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, v); });
        const value = 'MediaBrowser Client="External Player", Device="Browser", DeviceId="' + auth.device + '", Version="1.2.3", Token="' + auth.token + '"';
        for (const headers of [{ Authorization: value }, { "X-Emby-Token": auth.token }, { "X-Emby-Authorization": value }]) {
            const response = await fetch(url, { headers, credentials: "same-origin", redirect: "error" });
            if (response.ok) return response.json();
            if (response.status !== 401 && response.status !== 403) {
                const err = Error("Jellyfin API " + path + " 返回 HTTP " + response.status);
                err.status = response.status;
                throw err;
            }
        }
        throw Error("Jellyfin 登录验证失败，请刷新或重新登录");
    }
    function activeSelect(selector) {
        return [...document.querySelectorAll(selector)].find(el => !el.closest(".hide,.hidden,[hidden]") && !el.disabled && el.value !== "");
    }
    async function getJellyfinMediaInfo() {
        const auth = getJellyfinAuth();
        const itemId = routeKey();
        if (!itemId) throw Error("未找到当前影片 ID");
        const getItem = async id => {
            try { return await jfRequest("/Items/" + encodeURIComponent(id), { UserId: auth.user }, auth); }
            catch (e) {
                if (e.status !== 404 && e.status !== 405) throw e;
                return jfRequest("/Users/" + encodeURIComponent(auth.user) + "/Items/" + encodeURIComponent(id), {}, auth);
            }
        };
        let item = await getItem(itemId);
        if (item.Type === "Series") {
            const next = await jfRequest("/Shows/NextUp", { UserId: auth.user, SeriesId: itemId, Limit: 1 }, auth).catch(() => null);
            if (next?.Items?.length) item = await getItem(next.Items[0].Id);
        }
        if (item.IsFolder || ["Series","Season","Playlist","BoxSet"].includes(item.Type)) {
            const children = await jfRequest("/Items", { UserId: auth.user, ParentId: item.Id, Recursive: true, IncludeItemTypes: "Movie,Episode,Video,MusicVideo", Limit: 1 }, auth);
            if (!children.Items?.length) throw Error("该目录没有可播放的视频");
            item = await getItem(children.Items[0].Id);
        }
        const selected = item.Id === itemId ? activeSelect(".itemDetailPage select.selectSource, .itemDetailPage select.selectMediaSource, select.selectSource")?.value : "";
        let info;
        try { info = await jfRequest("/Items/" + encodeURIComponent(item.Id) + "/PlaybackInfo", { UserId: auth.user, MediaSourceId: selected }, auth); }
        catch (error) {
            if (!item.MediaSources?.length) throw error;
        }
        if (routeKey() !== itemId) throw Error("影片页面已切换，请重新点击");
        const sources = info?.MediaSources?.length ? info.MediaSources : item.MediaSources || [];
        const mediaSource = sources.find(m => m.Id === selected) || sources[0];
        if (!mediaSource?.Id) throw Error("没有获取到可播放的媒体源");
        const position = Math.floor((item.UserData?.PlaybackPositionTicks || 0) / 10000);
        const path = String(mediaSource.Path || "");
        const stream = new URL(pageBase + "/Videos/" + encodeURIComponent(item.Id) + "/stream");
        for (const [k,v] of Object.entries({ Static: "true", MediaSourceId: mediaSource.Id, DeviceId: auth.device, api_key: auth.token })) stream.searchParams.set(k,v);
        // Keep signed STRM URLs unchanged; never append Jellyfin credentials to a third-party URL.
        const direct = localStorage.getItem(lsKeys.strmDirect) === "1" && /^https?:\/\//i.test(path);
        const streamUrl = direct ? path : stream.href;
        const subPath = getSubPath(mediaSource, item, item.Id === itemId);
        let subUrl = "";
        if (subPath) {
            const sub = new URL(pageBase + "/Videos/" + encodeURIComponent(item.Id) + subPath);
            sub.searchParams.set("api_key",auth.token);
            subUrl = sub.href;
        }
        const intent = await getIntent({...mediaSource, Path: path, Name: mediaSource.Name || item.Name}, position);
        if (!intent.title) intent.title = item.Name || "Video";
        return { streamUrl, subUrl, intent, itemId: item.Id, mediaSourceId: mediaSource.Id };
    }

    async function getItemInfo(client, userId, itemId) {
        let item = await client.getItem(userId, itemId);
        if (item.Type === "Series") {
            const next = await client.getNextUpEpisodes({ SeriesId: itemId, UserId: userId });
            if (next?.Items?.length) return client.getItem(userId, next.Items[0].Id);
        }
        if (item.Type === "Season") {
            const season = await client.getItems(userId, { parentId: itemId, IsFolder: false, Limit: 1 });
            if (!season?.Items?.length) throw Error("该季度没有可播放的视频");
            return client.getItem(userId, season.Items[0].Id);
        }
        if (item.MediaSources?.length || ["Movie","Episode","Video","MusicVideo","Audio","Program","TvChannel"].includes(item.Type)) return item;
        const first = await client.getItems(userId, { parentId: itemId, Recursive: true, IsFolder: false, Limit: 1 });
        if (!first?.Items?.length) throw Error("该目录没有可播放的视频");
        return client.getItem(userId, first.Items[0].Id);
    }

    function embyApiBase(base) {
        const clean = base.replace(/\/$/, "");
        return /\/emby$/i.test(clean) ? clean : clean + "/emby";
    }
    function originalHttpPath(path, apiBase) {
        if (typeof path !== "string" || !/^https?:\/\//i.test(path) || /[\r\n]/.test(path)) return "";
        try {
            const url = new URL(path);
            if (url.username || url.password || !url.hostname || /\.strm$/i.test(url.pathname)) return "";
            // A media-server endpoint is not the raw remote STRM URL.
            if (url.origin === new URL(apiBase).origin &&
                /\/(?:videos\/[^/]+\/(?:stream(?:[./]|$)|master\.m3u8)|items\/[^/]+\/download(?:[./]|$))/i.test(url.pathname)) return "";
            return path;
        } catch { return ""; }
    }
    function selectEmbySource(itemSources, playbackSources, selected, apiBase) {
        const original = itemSources.find(m => String(m.Id) === String(selected)) || (!selected ? itemSources[0] : null);
        const fresh = playbackSources.find(m => String(m.Id) === String(selected || original?.Id)) || (!selected && (!original || (itemSources.length === 1 && playbackSources.length === 1)) ? playbackSources[0] : null);
        if (original && fresh) {
            const sameSource = String(original.Id) === String(fresh.Id);
            const path = originalHttpPath(fresh.Path, apiBase) ||
                (sameSource ? originalHttpPath(original.Path, apiBase) : "") || fresh.Path || (sameSource ? original.Path : "");
            return {...original, ...fresh, Path: path};
        }
        return fresh || original || null;
    }
    function embyPlaybackRoute(mediaSource, enabled, apiBase) {
        if (!enabled) return { routeMode:"server", routeReason:"STRM 直连未开启" };
        if (mediaSource.RequiresOpening || Object.keys(mediaSource.RequiredHttpHeaders || {}).length)
            return { routeMode:"server", routeReason:"媒体源需要额外请求头或打开会话，外部播放器无法通用传递" };
        const directUrl = originalHttpPath(mediaSource.Path, apiBase);
        if (directUrl) return { routeMode:"direct", routeReason:"Emby 媒体源提供了原始 HTTP(S) 链接", directUrl };
        return { routeMode:"server", routeReason:"Emby 未提供可直接使用的原始 HTTP(S) 链接" };
    }
    async function getEmbyPlaybackInfo(apiBase, id, userId, token) {
        const url = new URL(apiBase + "/Items/" + encodeURIComponent(id) + "/PlaybackInfo");
        url.searchParams.set("UserId", userId);
        const response = await fetch(url, {headers:{"X-Emby-Token":token}, credentials:"same-origin", redirect:"error"});
        if (!response.ok) throw Error("Emby PlaybackInfo HTTP " + response.status);
        return response.json();
    }

    function safeURI(value) {
        return encodeURI(value).replace(/%25([0-9A-Fa-f]{2})/g, "%$1");
    }
    function getSeek(position) {
        let ticks = position * 10000;
        let parts = []
            , hours = ticks / 36e9;
        (hours = Math.floor(hours)) && parts.push(hours);
        let minutes = (ticks -= 36e9 * hours) / 6e8;
        ticks -= 6e8 * (minutes = Math.floor(minutes)),
            minutes < 10 && hours && (minutes = "0" + minutes),
            parts.push(minutes);
        let seconds = ticks / 1e7;
        return (seconds = Math.floor(seconds)) < 10 && (seconds = "0" + seconds),
            parts.push(seconds),
            parts.join(":")
    }

    // STRM may expose only the video URL in PlaybackInfo; external subtitles
    // are served by the media server rather than the remote video host.
    function getSubPath(mediaSource, item, useSelection = true) {
        const itemSources = item?.MediaSources || [];
        const matching = itemSources.find(m => m.Id === mediaSource.Id);
        const streams = new Map();
        for (const list of [
            itemSources.length <= 1 && (!itemSources.length || matching || !itemSources[0].Id) ? item?.MediaStreams : [],
            matching?.MediaStreams,
            mediaSource.MediaStreams
        ]) {
            for (const m of list || []) {
                if (m.Index == null || !/^\d+$/.test(String(m.Index))) continue;
                const key = String(m.Index);
                streams.set(key, {...streams.get(key), ...m});
            }
        }
        const subtitleExt = /\.(srt|ass|ssa|vtt|sub|sup|smi|ttml)(?:$|[?#])/i;
        const subs = [...streams.values()].filter(m =>
            (m.Type === "Subtitle" || (!m.Type && subtitleExt.test(m.Path || ""))) &&
            (m.IsExternal === true || (m.IsExternal == null && subtitleExt.test(m.Path || "")))
        );
        const select = useSelection && activeSelect("select.selectSubtitles, select.selectSubtitle");
        let chosen;
        const auto = localStorage.getItem(lsKeys.autoSubtitle) !== "0";
        if (select && /^-?\d+$/.test(select.value) && (Number(select.value) >= 0 || !auto)) {
            // Respect an explicitly selected track; optionally match external subtitles when no track is selected.
            chosen = subs.find(m => String(m.Index) === select.value);
        } else {
            const zh = m => /^(chi|zho|zh|chs|cht|cmn)([-_]|$)/i.test(m.Language || "") ||
                /中文|简体|繁体|mandarin|chinese/i.test(m.DisplayTitle || m.Title || "") ||
                /[._-](chs|cht|zh|zh-cn|zh-tw|chi|zho)[._-]/i.test(m.Path || "");
            chosen = subs.find(m => String(m.Index) === String(mediaSource.DefaultSubtitleStreamIndex)) ||
                subs.find(zh) || subs.find(m => m.IsDefault) || subs[0];
        }
        if (!chosen) return "";
        const codec = String(chosen.Codec || (chosen.Path || "").match(subtitleExt)?.[1] || "").toLowerCase();
        const format = ({subrip:"srt",webvtt:"vtt"})[codec] || codec;
        if (!/^[a-z0-9]+$/.test(format)) return "";
        return "/" + encodeURIComponent(mediaSource.Id) + "/Subtitles/" + encodeURIComponent(chosen.Index) + "/Stream." + format;
    }

    async function getEmbyMediaInfo() {
        if (!isEmby) return getJellyfinMediaInfo();
        const client = CLIENTS().find(c => typeof c.getItem === "function" && typeof c.accessToken === "function");
        if (!client) throw Error("未找到 Emby 网页客户端，请刷新页面");
        const userId = client._serverInfo?.UserId || client.getCurrentUserId?.();
        const accessToken = client.accessToken();
        const routeId = routeKey();
        if (!routeId || !userId || !accessToken) throw Error("无法读取 Emby 当前影片或登录凭证");
        const itemInfo = await getItemInfo(client, userId, routeId);
        const itemSources = itemInfo.MediaSources || [];
        const selected = String(itemInfo.Id) === String(routeId) ? activeSelect(selectors.selectSource)?.value || "" : "";
        const directEnabled = localStorage.getItem(lsKeys.strmDirect) === "1";
        const apiBase = embyApiBase(pageBase);
        let playbackInfo;
        // PlaybackInfo can expose the resolved STRM URL even when the item
        // metadata still points at a NAS .strm file. Never fetch the video itself.
        if (directEnabled || !itemSources.length) {
            try { playbackInfo = await getEmbyPlaybackInfo(apiBase, itemInfo.Id, userId, accessToken); }
            catch { if (!itemSources.length) throw Error("无法获取 Emby 媒体源，请检查服务器与媒体库"); }
        }
        if (routeKey() !== routeId) throw Error("影片页面已切换，请重新点击");
        const mediaSource = selectEmbySource(itemSources, playbackInfo?.MediaSources || [], selected, apiBase);
        if (!mediaSource?.Id) throw Error("没有获取到当前选中的 Emby 媒体源");
        const baseUrl = apiBase + "/Videos/" + encodeURIComponent(itemInfo.Id);
        const subPath = getSubPath(mediaSource, itemInfo, String(itemInfo.Id) === String(routeId));
        const sub = subPath ? new URL(baseUrl + subPath) : null;
        if (sub) sub.searchParams.set("api_key", accessToken);
        const route = embyPlaybackRoute(mediaSource, directEnabled, apiBase);
        let streamUrl = route.directUrl;
        if (!streamUrl) {
            const container = String(mediaSource.Container || "").toLowerCase();
            let relative = mediaSource.IsInfiniteStream ? "master.m3u8" :
                (/^[a-z0-9]+$/.test(container) && container !== "strm" ? "stream." + container : "stream");
            if (useRealFileName && !mediaSource.IsInfiniteStream) {
                const fileName = String(mediaSource.Path || "").replace(fileNameReg, "");
                if (fileName) relative = "stream/" + encodeURIComponent(fileName);
            }
            const stream = new URL(baseUrl + "/" + relative);
            for (const [k,v] of Object.entries({
                api_key:accessToken, Static:"true", MediaSourceId:mediaSource.Id,
                DeviceId:client.deviceId?.() || client._deviceId, PlaySessionId:playbackInfo?.PlaySessionId
            })) if (v != null && v !== "") stream.searchParams.set(k, v);
            streamUrl = stream.href;
        }
        const position = Math.floor((itemInfo.UserData?.PlaybackPositionTicks || 0) / 10000);
        const intent = await getIntent(mediaSource, position);
        return {streamUrl, subUrl:sub?.href || "", intent, routeMode:route.routeMode, routeReason:route.routeReason};
    }

    async function getIntent(mediaSource, position) {
        // Live TV program query items interface has no path
        const rawTitle = String(mediaSource.Path || "").replace(fileNameReg, "");
        let title = mediaSource.IsInfiniteStream ? mediaSource.Name : rawTitle;
        try { title = decodeURIComponent(title || ""); } catch {}
        title ||= mediaSource.Name || "";
        let externalSubs = (mediaSource.MediaStreams || []).filter(m => m.IsExternal == true);
        let subs = ''; // Requires android.net.uri[] ?
        let subs_name = '';
        let subs_filename = '';
        let subs_enable = '';
        if (externalSubs) {
            subs_name = externalSubs.map(s => s.DisplayTitle);
            subs_filename = externalSubs.map(s => String(s.Path || '').split('/').pop());
        }
        return {
            title: title,
            position: position,
            subs: subs,
            subs_name: subs_name,
            subs_filename: subs_filename,
            subs_enable: subs_enable,
            path: mediaSource.Path,
        };
    }

    // URL with "intent" scheme only support
    // String => 'S'
    // Boolean =>'B'
    // Byte => 'b'
    // Character => 'c'
    // Double => 'd'
    // Float => 'f'
    // Integer => 'i'
    // Long => 'l'
    // Short => 's'

    async function embyPot() {
        const mediaInfo = await getEmbyMediaInfo();
        const intent = mediaInfo.intent;
        const notCurrentPotArg = localStorage.getItem(lsKeys.notCurrentPot) === "1" ? "" : "/current";
        let potUrl = `potplayer://${safeURI(mediaInfo.streamUrl)} /sub=${safeURI(mediaInfo.subUrl)} ${notCurrentPotArg} /seek=${getSeek(intent.position)} /title="${intent.title}"`;
        await writeClipboard(potUrl);
        // Test shows no spaces also work, potplayer will automatically convert DeepLink to command line arguments, full parameters: PotPlayer About => Command Line Options
        potUrl = `potplayer://${notCurrentPotArg}/clipboard`;
        window.open(potUrl, "_self");
    }

    // async function embyPot() {
    //     let mediaInfo = await getEmbyMediaInfo();
    //     let intent = mediaInfo.intent;
    //     let potUrl = `potplayer://${safeURI(mediaInfo.streamUrl)} /sub=${safeURI(mediaInfo.subUrl)} /current /seek=${getSeek(intent.position)}`;
    //     potUrl += useRealFileName ? '' : ` /title="${intent.title}"`;
    //     window.open(potUrl, "_self");
    // }

    // https://wiki.videolan.org/Android_Player_Intents/
    async function embyVlc() {
        let mediaInfo = await getEmbyMediaInfo();
        let intent = mediaInfo.intent;
        // android subtitles:  https://code.videolan.org/videolan/vlc-android/-/issues/1903
        let vlcUrl = `intent:${safeURI(mediaInfo.streamUrl)}#Intent;package=org.videolan.vlc;type=video/*;S.subtitles_location=${safeURI(mediaInfo.subUrl)};S.title=${encodeURI(intent.title)};i.position=${intent.position};end`;
        if (OS.isWindows() || OS.isMacOS()) {
            // Desktop requires additional setup, refer to this project:
            // new: https://github.com/northsea4/vlc-protocol
            // old: https://github.com/stefansundin/vlc-protocol
            vlcUrl = `vlc://${safeURI(mediaInfo.streamUrl)}`;
        }
        if (OS.isIOS()) {
            // https://wiki.videolan.org/Documentation:IOS/#x-callback-url
            // https://code.videolan.org/videolan/vlc-ios/-/commit/55e27ed69e2fce7d87c47c9342f8889fda356aa9
            vlcUrl = `vlc-x-callback://x-callback-url/stream?url=${encodeURIComponent(mediaInfo.streamUrl)}&sub=${encodeURIComponent(mediaInfo.subUrl)}`;
        }
        window.open(vlcUrl, "_self");
    }

    // MPV
    async function embyMPV() {
        let mediaInfo = await getEmbyMediaInfo();
        // Desktop requires additional setup, refer to this project: https://github.com/akiirui/mpv-handler
        let streamUrl64 = btoa(String.fromCharCode.apply(null, new Uint8Array(new TextEncoder().encode(mediaInfo.streamUrl))))
            .replace(/\//g, "_").replace(/\+/g, "-").replace(/\=/g, "");
        let MPVUrl = `mpv://play/${streamUrl64}`;
        if (mediaInfo.subUrl.length > 0) {
            let subUrl64 = btoa(mediaInfo.subUrl).replace(/\//g, "_").replace(/\+/g, "-").replace(/\=/g, "");
            MPVUrl = `mpv://play/${streamUrl64}/?subfile=${subUrl64}`;
        }

        if (OS.isIOS() || OS.isAndroid()) {
            MPVUrl = `mpv://${safeURI(mediaInfo.streamUrl)}`;
        }
        if (OS.isMacOS()) {
            MPVUrl = `mpvplay://${safeURI(mediaInfo.streamUrl)}`;
        }

        window.open(MPVUrl, "_self");
    }

    function ensureIinaPair() {
        let value = localStorage.getItem(lsKeys.iinaBridgePair);
        if (!/^[a-f0-9]{32}$/.test(value || "")) {
            value = Array.from(crypto.getRandomValues(new Uint8Array(16)),
                n => n.toString(16).padStart(2,"0")).join("");
            localStorage.setItem(lsKeys.iinaBridgePair,value);
        }
        return value;
    }
    function iinaBridgeUrl(mediaInfo, pair) {
        const valid = id => /^[A-Za-z0-9_-]{1,128}$/.test(id || "");
        if (!valid(mediaInfo.itemId) || !valid(mediaInfo.mediaSourceId) ||
            !/^[a-f0-9]{32}$/.test(pair || "") ||
            !/^https?:\/\//i.test(mediaInfo.streamUrl)) {
            throw Error("无法为该媒体源生成 IINA 字幕桥接地址");
        }
        const index = mediaInfo.subUrl?.match(/\/Subtitles\/(\d{1,8})\//i)?.[1] || "x";
        // Preserve every original query parameter byte. The URL fragment is
        // not sent in HTTP requests and contains no Jellyfin access token.
        const sep = mediaInfo.streamUrl.includes("#") ? "&" : "#";
        return mediaInfo.streamUrl + sep + "iina_jf=v1." + pair +
            "." + mediaInfo.itemId + "." + mediaInfo.mediaSourceId + "." + index;
    }
    // https://github.com/iina/iina/issues/1991
    async function embyIINA() {
        const mediaInfo = await getEmbyMediaInfo();
        const bridge = !isEmby && localStorage.getItem(lsKeys.iinaBridgeEnabled) === "1";
        const videoUrl = bridge ? iinaBridgeUrl(mediaInfo,ensureIinaPair()) : mediaInfo.streamUrl;
        const iinaUrl = `iina://weblink?url=${encodeURIComponent(videoUrl)}&new_window=1`;
        window.open(iinaUrl, "_self");
    }

    // Movist Pro macOS URL scheme. Clipboard remains available via settings
    // if the installed version does not accept the open URL parameter.
    async function embyMovistPro() {
        const mediaInfo = await getEmbyMediaInfo();
        const url = `movistpro://open?url=${encodeURIComponent(mediaInfo.streamUrl)}`;
        window.open(url, "_self");
    }

    // https://sites.google.com/site/mxvpen/api
    // https://mx.j2inter.com/api
    // https://support.mxplayer.in/support/solutions/folders/43000574903
    async function embyMX() {
        const mediaInfo = await getEmbyMediaInfo();
        const intent = mediaInfo.intent;
        // mxPlayer free
        const packageName = "com.mxtech.videoplayer.ad";
        const url = `intent:${safeURI(mediaInfo.streamUrl)}#Intent;package=${packageName};S.title=${encodeURI(intent.title)};i.position=${intent.position};end`;
        window.open(url, "_self");
    }

    async function embyMXPro() {
        const mediaInfo = await getEmbyMediaInfo();
        const intent = mediaInfo.intent;
        // mxPlayer Pro
        const packageName = "com.mxtech.videoplayer.pro";
        const url = `intent:${safeURI(mediaInfo.streamUrl)}#Intent;package=${packageName};S.title=${encodeURI(intent.title)};i.position=${intent.position};end`;
        window.open(url, "_self");
    }

    async function embyNPlayer() {
        let mediaInfo = await getEmbyMediaInfo();
        let nUrl = OS.isMacOS()
            ? `nplayer-mac://weblink?url=${encodeURIComponent(mediaInfo.streamUrl)}&new_window=1` 
            : `nplayer-${safeURI(mediaInfo.streamUrl)}`;
        window.open(nUrl, "_self");
    }

    async function embyInfuse() {
        let mediaInfo = await getEmbyMediaInfo();
        // sub parameter limitation: Play single video file with external subtitles (Infuse 7.6.2 and above)
        // see: https://support.firecore.com/hc/zh-cn/articles/215090997
        let infuseUrl = `infuse://x-callback-url/play?url=${encodeURIComponent(mediaInfo.streamUrl)}&sub=${encodeURIComponent(mediaInfo.subUrl)}`;
        window.open(infuseUrl, "_self");
    }

    // StellarPlayer
    async function embyStellarPlayer() {
        let mediaInfo = await getEmbyMediaInfo();
        let stellarPlayerUrl = `stellar://play/${safeURI(mediaInfo.streamUrl)}`;
        window.open(stellarPlayerUrl, "_self");
    }

    // MPV
    async function embyMPV() {
        let mediaInfo = await getEmbyMediaInfo();
        // Desktop requires additional setup, use this project: https://github.com/akiirui/mpv-handler
        let streamUrl64 = btoa(String.fromCharCode.apply(null, new Uint8Array(new TextEncoder().encode(mediaInfo.streamUrl))))
            .replace(/\//g, "_").replace(/\+/g, "-").replace(/\=/g, "");
        let MPVUrl = `mpv-handler://play/${streamUrl64}`;
        if (mediaInfo.subUrl.length > 0) {
            let subUrl64 = btoa(mediaInfo.subUrl).replace(/\//g, "_").replace(/\+/g, "-").replace(/\=/g, "");
            MPVUrl = `mpv-handler://play/${streamUrl64}/?subfile=${subUrl64}`;
        }

        if (OS.isIOS() || OS.isAndroid()) {
            MPVUrl = `mpv-handler://${safeURI(mediaInfo.streamUrl)}`;
        }

        window.open(MPVUrl, "_self");
    }

    // see https://greasyfork.org/zh-CN/scripts/443916
    async function embyDDPlay() {
        // Check if windows local path
        const fullPathEle = document.querySelector(".mediaSources .mediaSource .sectionTitle > div:not([class]):first-child");
        let fullPath = fullPathEle ? fullPathEle.innerText : "";
        let ddplayUrl;
        if (new RegExp('^[a-zA-Z]:').test(fullPath)) {
            ddplayUrl = `ddplay:${encodeURIComponent(fullPath)}`;
        } else {
            console.log("File path is not local path, will use streaming playback");
            const mediaInfo = await getEmbyMediaInfo();
            const intent = mediaInfo.intent;
            if (!fullPath) {
                fullPath = intent.title;
            }
            const urlPart = mediaInfo.streamUrl + `|filePath=${fullPath}`;
            ddplayUrl = `ddplay:${encodeURIComponent(urlPart)}`;
            if (OS.isAndroid()) {
                // Subtitles Not Supported: https://github.com/kaedei/dandanplay-libraryindex/blob/master/api/ClientProtocol.md
                ddplayUrl = `intent:${encodeURI(urlPart)}#Intent;package=com.xyoye.dandanplay;type=video/*;end`;
            }
        }
        window.open(ddplayUrl, "_self");
    }

    async function embyFileball() {
        const mediaInfo = await getEmbyMediaInfo();
        // see: app about, URL Schemes
        const url = `filebox://play?url=${encodeURIComponent(mediaInfo.streamUrl)}`;
        window.open(url, "_self");
    }

    async function embyOmniPlayer() {
        const mediaInfo = await getEmbyMediaInfo();
        // see: https://github.com/AlistGo/alist-web/blob/main/src/pages/home/previews/video_box.tsx
        const url = `omniplayer://weblink?url=${encodeURIComponent(mediaInfo.streamUrl)}`;
        window.open(url, "_self");
    }

    async function embyFigPlayer() {
        const mediaInfo = await getEmbyMediaInfo();
        // see: https://github.com/AlistGo/alist-web/blob/main/src/pages/home/previews/video_box.tsx
        const url = `figplayer://weblink?url=${encodeURIComponent(mediaInfo.streamUrl)}`;
        window.open(url, "_self");
    }

    async function embySenPlayer() {
        const mediaInfo = await getEmbyMediaInfo();
        // see: app about, URL Schemes
        const url = `SenPlayer://x-callback-url/play?url=${encodeURIComponent(mediaInfo.streamUrl)}` +
            (mediaInfo.subUrl ? "&subtitleURL=" + encodeURIComponent(mediaInfo.subUrl) +
                "&sub=" + encodeURIComponent(mediaInfo.subUrl) : "");
        window.open(url, "_self");
    }

    async function embyCopyUrl() {
        const mediaInfo = await getEmbyMediaInfo();
        const streamUrl = mediaInfo.streamUrl;
        if (await writeClipboard(streamUrl)) {
            const label = this.querySelector('.button-text');
            if (label) { label.textContent = '已复制'; setTimeout(() => { label.textContent = '复制播放链接'; }, 1600); }
        } else { throw Error('复制失败，请检查浏览器剪贴板权限'); }
    }

    async function writeClipboard(text) {
        let flag = false;
        if (navigator.clipboard) {
            // Firefox needs https
            try {
                await navigator.clipboard.writeText(text);
                flag = true;
                console.log("Successfully used navigator.clipboard modern clipboard implementation");
            } catch (error) {
                flag = writeClipboardLegacy(text);
            }
        } else {
            flag = writeClipboardLegacy(text);
            console.log("navigator.clipboard modern clipboard implementation not available, using legacy implementation");
        }
        return flag;
    }

    function writeClipboardLegacy(text) {
        let textarea = document.createElement('textarea');
        (document.querySelector('#' + settingsId + '[open]') || document.body).appendChild(textarea);
        textarea.style.position = 'absolute';
        textarea.style.clip = 'rect(0 0 0 0)';
        textarea.value = text;
        textarea.select();
        try { return document.execCommand('copy', true); }
        catch { return false; }
        finally { textarea.remove(); }
    }

    // SPA navigation and late-rendered detail pages (Emby + Jellyfin).
    let timer, lastAnchor;
    function scan() {
        const key = routeKey();
        const existing = document.getElementById(playBtnsWrapperId);
        const dialog = document.getElementById(settingsId);
        if (dialog && dialog.dataset.itemKey !== key) closeSettings();
        if (!key) { existing?.remove(); lastAnchor = null; return; }
        const server = detectServer();
        if (server === null) return;
        isEmby = server;
        const anchor = findDetailAnchor();
        if (!anchor) return;
        if (existing && existing.dataset.itemKey === key && lastAnchor === anchor && existing.isConnected && visible(existing) && toolbarPositionCurrent(anchor, existing, isEmby)) return;
        init();
        lastAnchor = anchor;
    }
    function schedule() {
        clearTimeout(timer);
        timer = setTimeout(scan, 120);
    }
    document.addEventListener("viewbeforeshow", schedule);
    document.addEventListener("viewshow", schedule);
    window.addEventListener("hashchange", schedule);
    window.addEventListener("popstate", schedule);
    new MutationObserver(schedule).observe(document.body, {
        childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"]
    });
    setInterval(scan, 2000);
    scan();
})();
