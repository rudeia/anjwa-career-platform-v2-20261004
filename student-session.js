/* Keep the typed number separate from the owner until the student chooses an action. */
(function (root) {
  "use strict";
  const valid = value => /^\d{4,12}$/.test(value);
  function bind({ input, bar, container, owner, exists, open, finish, flush, recover, guestHasWork }) {
    const panel = document.createElement("div");
    panel.className = "student-session";
    panel.innerHTML = `
      <span role="status" aria-live="polite"></span>
      <button type="button" data-session="open" hidden></button>
      <button type="button" data-session="correct" hidden>학번 정정</button>
      <button type="button" data-session="cancel" hidden>취소</button>
      <button type="button" data-session="recover" hidden>이전 버전의 학번 없는 기록 열기</button>
      <button type="button" data-session="finish" hidden>작성 마치기 · 학생 전환</button>`;
    bar.after(panel);
    const status = panel.querySelector("span");
    const action = id => panel.querySelector('[data-session="' + id + '"]');
    const pending = () => input.value !== owner();
    function render() {
      const previous = owner(), number = input.value;
      const changed = pending(), saved = valid(number) && exists(number);
      const hold = changed && (!!previous || saved);
      container.classList.toggle("student-switching", hold);
      panel.classList.toggle("is-pending", changed);
      action("open").hidden = !hold || !valid(number);
      action("open").textContent = saved ? "내 기록 열기" : "다른 학생 작성";
      action("correct").hidden = !changed || !previous || !valid(number) || saved;
      action("cancel").hidden = !hold;
      action("finish").hidden = changed || (!previous && !guestHasWork());
      action("recover").hidden = changed || !!previous || !recover || !exists("");
      if (changed) {
        status.textContent = !valid(number) ? "학번을 숫자 4~12자리로 입력하세요."
          : saved ? "이 학번으로 저장한 기록이 있습니다. 본인의 기록만 열어 주세요."
          : previous ? "다른 학생은 빈 양식으로 시작합니다. 내 기록을 옮길 때만 학번을 정정하세요."
          : "입력란을 나가면 이 학번으로 저장합니다.";
      } else {
        status.textContent = previous ? "공용 기기에서는 작성이 끝나면 학생을 전환하세요."
          : "학번을 입력하면 이 기기에 저장한 내 기록을 이어 쓸 수 있습니다.";
      }
    }
    function sync() {
      input.value = owner();
      render();
    }
    function attempt(fn) {
      try { fn(); sync(); }
      catch (error) { render(); status.textContent = error.message || "저장 공간을 확인한 뒤 다시 시도하세요."; }
    }
    function start(correct = false) {
      const number = input.value, previous = owner();
      if (!pending() || !valid(number)) return;
      if (correct && (!previous || exists(number) || !root.confirm("내가 작성한 내용을 " + number + " 학번으로 옮길까요? 이전 학번에서는 열 수 없습니다."))) return;
      if (!previous && guestHasWork()) {
        const message = exists(number)
          ? "현재 화면에서 학번 없이 작성한 내용이 사라집니다. 저장된 기록을 열까요?"
          : "이 화면에서 작성한 내용이 본인의 기록인가요? 확인하면 " + number + " 학번으로 저장됩니다.";
        if (!root.confirm(message)) { sync(); return; }
      }
      attempt(() => { flush(); open(number, correct); });
    }
    function end() {
      if (!owner() && guestHasWork() && !root.confirm("학번 없이 작성한 내용을 비우고 다른 학생이 작성하도록 전환할까요?")) return;
      attempt(() => { flush(); finish(); });
    }
    input.addEventListener("input", () => {
      input.value = input.value.replace(/\D/g, "").slice(0, 12);
      render();
    });
    input.addEventListener("change", () => {
      if (!owner() && valid(input.value) && !exists(input.value)) start();
      else render();
    });
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") { event.preventDefault(); start(); }
      if (event.key === "Escape") sync();
    });
    action("open").addEventListener("click", () => start());
    action("correct").addEventListener("click", () => start(true));
    action("cancel").addEventListener("click", sync);
    action("finish").addEventListener("click", () => { end(); input.focus(); });
    action("recover").addEventListener("click", () => {
      if (root.confirm("이전 버전에서 본인이 학번 없이 작성한 기록인가요? 열면 현재 화면에 작성한 내용이 바뀝니다.")) {
        attempt(recover);
      }
    });
    sync();
    return { pending, sync, end, render };
  }
  root.AnjwaStudentSession = { bind };
})(window);
