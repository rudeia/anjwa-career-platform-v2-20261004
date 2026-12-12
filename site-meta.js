(() => {
  const RELEASE = Object.freeze({
    version: "2.19.00",
    releasedAt: "2026-12-12T12:54:03+09:00"
  });
  const PUBLIC_APP_URL = "https://anjwa-career.vercel.app/";

  function seoulDateParts(value) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(value);
    return Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
  }

  function renderFooter() {
    if (document.querySelector(".site-update-footer")) return;
    const parts = seoulDateParts(new Date(RELEASE.releasedAt));
    const displayDate = `${parts.year}.${parts.month}.${parts.day} ${parts.hour}:${parts.minute}`;
    const footer = document.createElement("footer");
    footer.className = "site-update-footer";
    footer.setAttribute("aria-label", "페이지 버전 정보");
    footer.innerHTML = `
      <div class="site-version-share">
        <span>버전</span><strong>${RELEASE.version}</strong>
        <button type="button" class="site-share-open" aria-haspopup="dialog" aria-controls="site-share-dialog">공유</button>
      </div>
      <span class="site-update-time">최종 수정 <time datetime="${RELEASE.releasedAt}">${displayDate}</time></span>
      <a class="teacher-dashboard-link" href="./teacher-dashboard.html">교사용 과목 수합</a>
    `;
    if (document.body.hasAttribute("data-demand-teacher")) footer.querySelector(".teacher-dashboard-link").remove();
    document.body.append(footer);
    addShareDialog(footer.querySelector(".site-share-open"));
    const toolbar = document.getElementById("siteUtilities");
    if (toolbar) {
      const info = document.createElement("div");
      info.className = "site-release-info";
      info.innerHTML = `<span>버전 <strong>${RELEASE.version}</strong></span><span>최종 수정 <time datetime="${RELEASE.releasedAt}">${displayDate}</time></span>`;
      toolbar.prepend(info);
    }
  }

  function addShareDialog(openButton) {
    const dialog = document.createElement("dialog");
    dialog.id = "site-share-dialog";
    dialog.className = "site-share-dialog";
    dialog.setAttribute("aria-labelledby", "site-share-title");
    dialog.innerHTML = `
      <div class="site-share-header">
        <h2 id="site-share-title">교육과정 도우미 공유</h2>
        <form method="dialog"><button type="submit" autofocus>닫기</button></form>
      </div>
      <img class="site-share-qr" src="./assets/share/anjwa-career-qr.png"
        alt="안좌고 교육과정 도우미 접속 QR 코드" width="333" height="333">
      <a class="site-share-url" href="${PUBLIC_APP_URL}">${PUBLIC_APP_URL}</a>
      <button type="button" class="site-share-copy">링크 복사</button>
      <p class="site-share-status" role="status"></p>
    `;
    document.body.append(dialog);

    const status = dialog.querySelector(".site-share-status");
    const link = dialog.querySelector(".site-share-url");
    openButton.addEventListener("click", () => {
      status.textContent = "";
      dialog.showModal();
    });
    dialog.addEventListener("close", () => openButton.focus({ preventScroll: true }));
    dialog.querySelector(".site-share-copy").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(PUBLIC_APP_URL);
        status.textContent = "링크를 복사했어요.";
      } catch {
        const selection = window.getSelection();
        if (selection) {
          const range = document.createRange();
          range.selectNodeContents(link);
          selection.removeAllRanges();
          selection.addRange(range);
        }
        status.textContent = "선택된 주소를 복사하거나 주소를 길게 눌러 복사해 주세요.";
      }
    });
  }

  function addStyles() {
    if (document.querySelector("style[data-site-update-footer]")) return;
    const style = document.createElement("style");
    style.dataset.siteUpdateFooter = "true";
    style.textContent = `
      .site-update-footer {
        box-sizing: border-box;
        width: min(100% - 32px, 1440px);
        margin: 32px auto 18px;
        padding: 14px 4px 0;
        border-top: 1px solid var(--theme-line-cacdc7d8, #d9e1dc);
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        align-items: center;
        gap: 6px 10px;
        color: var(--theme-fg-5f1f1056, #66736d);
        font-family: inherit;
        font-size: 13px;
        letter-spacing: 0;
      }
      .site-version-share { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
      .site-update-time { white-space: nowrap; }
      .site-update-footer strong { color: var(--theme-fg-27799d78, #17211c); }
      .site-update-footer time { color: var(--theme-fg-5f1f1056, #66736d); font-weight: 600; }
      .site-update-footer .teacher-dashboard-link {
        min-height: 28px;
        margin-left: 5px;
        padding: 4px 8px;
        border: 1px solid var(--theme-line-cacdc7d8, #d9e1dc);
        border-radius: 5px;
        background: var(--theme-bg-e08de713, #fff);
        color: var(--theme-fg-ee8faf0c, #405149);
        font-size: 12px;
        font-weight: 750;
        line-height: 18px;
        text-decoration: none;
      }
      .site-update-footer .teacher-dashboard-link:hover { border-color: var(--theme-line-5f13b7c3, #267a55); color: var(--theme-fg-5f13b7c3, #267a55); }
      .site-share-open, .site-share-dialog button {
        min-height: 36px;
        padding: 6px 12px;
        border: 1px solid var(--theme-line-cacdc7d8, #d9e1dc);
        border-radius: 8px;
        background: var(--theme-bg-e08de713, #fff);
        color: var(--theme-fg-27799d78, #17211c);
        font: inherit;
        font-weight: 700;
        cursor: pointer;
      }
      .site-share-open:hover, .site-share-dialog button:hover {
        border-color: var(--theme-line-5f13b7c3, #267a55);
      }
      .site-share-dialog {
        box-sizing: border-box;
        width: min(calc(100% - 32px), 360px);
        max-height: calc(100% - 32px);
        margin: auto;
        padding: 18px;
        border: 1px solid var(--theme-line-cacdc7d8, #d9e1dc);
        border-radius: 16px;
        background: var(--theme-bg-e08de713, #fff);
        color: var(--theme-fg-27799d78, #17211c);
        box-shadow: 0 16px 48px #0003;
        text-align: center;
      }
      .site-share-dialog::backdrop { background: #0007; }
      .site-share-header { display: flex; justify-content: space-between; align-items: center; gap: 10px; text-align: left; }
      .site-share-header h2 { margin: 0; font-size: 18px; line-height: 1.4; }
      .site-share-header form { flex: none; margin: 0; }
      .site-share-qr { display: block; width: min(222px, 100%); height: auto; margin: 8px auto; background: #fff; image-rendering: pixelated; }
      .site-share-url { display: block; margin: 0 0 12px; color: var(--theme-fg-5f13b7c3, #267a55); overflow-wrap: anywhere; }
      .site-share-dialog .site-share-copy { min-height: 44px; width: 100%; }
      .site-share-status { min-height: 1.5em; margin: 8px 0 0; color: var(--theme-fg-5f1f1056, #66736d); font-size: 13px; }
      @media print { .site-update-footer, .site-share-dialog { display:none !important; } }
      @media (max-width: 620px) {
        .site-update-footer { width: calc(100% - 24px); margin-top: 24px; }
        .site-share-open { min-height: 44px; }
      }
    `;
    document.head.append(style);
  }

  function init() {
    addStyles();
    renderFooter();
  }

  if (document.readyState !== "complete") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
