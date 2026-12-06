(function () {
  if (window.ToothCharacter) return;

  const STYLE_ID = "tooth-character-styles";
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .tc-widget {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 12px 16px;
        border-radius: 16px;
        border: 2px solid var(--border-color, #d6e0ea);
        background: var(--card-bg, var(--bg-color, #ffffff));
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);
        user-select: none;
      }
      .tc-stage {
        position: relative;
        width: 96px;
        height: 108px;
        flex-shrink: 0;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .tc-svg {
        width: 96px;
        height: 108px;
        overflow: visible;
        transform-origin: 50% 65%;
        transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .tc-stage.tc-bounce .tc-svg {
        animation: tcBounceAnim 0.55s ease;
      }
      .tc-stage.tc-shake .tc-svg {
        animation: tcShakeAnim 0.42s ease;
      }
      .tc-stage.tc-nod .tc-svg {
        animation: tcNodAnim 0.5s ease;
      }
      @keyframes tcBounceAnim {
        0%   { transform: translateY(0) scale(1, 1); }
        25%  { transform: translateY(4px) scale(1.06, 0.92); }
        55%  { transform: translateY(-10px) scale(0.96, 1.05); }
        80%  { transform: translateY(1px) scale(1.02, 0.98); }
        100% { transform: translateY(0) scale(1, 1); }
      }
      @keyframes tcShakeAnim {
        0%, 100% { transform: translateX(0) rotate(0deg); }
        20% { transform: translateX(-6px) rotate(-4deg); }
        40% { transform: translateX(6px) rotate(4deg); }
        60% { transform: translateX(-4px) rotate(-2deg); }
        80% { transform: translateX(4px) rotate(2deg); }
      }
      @keyframes tcNodAnim {
        0%, 100% { transform: rotate(0deg); }
        30% { transform: rotate(6deg); }
        70% { transform: rotate(-4deg); }
      }
      .tc-bubble-wrap {
        flex: 1;
        min-width: 180px;
      }
      .tc-name-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 4px;
      }
      .tc-name {
        font-weight: 800;
        font-size: 14px;
      }
      .tc-mood-tag {
        font-size: 11px;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(28, 176, 246, 0.14);
        color: var(--duo-blue, #1cb0f6);
      }
      .tc-bubble {
        position: relative;
        font-size: 14px;
        line-height: 1.4;
        padding: 8px 12px;
        border-radius: 12px;
        background: var(--bg-color, #f4f7fb);
        border: 1px solid var(--border-color, #d6e0ea);
        min-height: 38px;
        display: flex;
        align-items: center;
      }
    `;
    document.head.appendChild(style);
  }

  function createSvgElement() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 200 220");
    svg.classList.add("tc-svg");

    svg.innerHTML = `
      <ellipse cx="100" cy="204" rx="46" ry="8" fill="#0f172a" opacity="0.14"></ellipse>

      <path d="M 52 46
               C 52 24, 82 20, 100 34
               C 118 20, 148 24, 148 46
               C 154 84, 145 118, 138 156
               C 134 178, 127 192, 116 192
               C 106 192, 104 170, 102 152
               C 100 135, 96 135, 94 152
               C 92 170, 90 192, 80 192
               C 69 192, 62 178, 58 156
               C 51 118, 42 84, 52 46 Z"
            fill="#ffffff" stroke="#1e293b" stroke-width="5.5" stroke-linejoin="round"></path>

      <ellipse cx="69" cy="103" rx="6.5" ry="4" fill="#fb7185" opacity="0.4"></ellipse>
      <ellipse cx="131" cy="103" rx="6.5" ry="4" fill="#fb7185" opacity="0.4"></ellipse>

      <g class="tc-brows">
        <path class="tc-brow-l" d="M 68 65 Q 81 57 92 63" fill="none" stroke="#1e293b" stroke-width="4.5" stroke-linecap="round"></path>
        <path class="tc-brow-r" d="M 108 63 Q 119 57 132 65" fill="none" stroke="#1e293b" stroke-width="4.5" stroke-linecap="round"></path>
      </g>

      <g class="tc-eye-l-open">
        <circle cx="81" cy="83" r="14.5" fill="#ffffff" stroke="#1e293b" stroke-width="4"></circle>
        <circle class="tc-pupil-l" cx="83" cy="84" r="6.8" fill="#1e293b"></circle>
        <circle cx="85.5" cy="81" r="2.5" fill="#ffffff"></circle>
      </g>

      <g class="tc-eye-l-closed" style="display:none;">
        <path d="M 68 84 Q 81 92 94 84" fill="none" stroke="#1e293b" stroke-width="4.2" stroke-linecap="round"></path>
      </g>

      <g class="tc-eye-r-open">
        <circle cx="119" cy="83" r="14.5" fill="#ffffff" stroke="#1e293b" stroke-width="4"></circle>
        <circle class="tc-pupil-r" cx="117" cy="84" r="6.8" fill="#1e293b"></circle>
        <circle cx="119.5" cy="81" r="2.5" fill="#ffffff"></circle>
      </g>

      <g class="tc-eye-r-closed" style="display:none;">
        <path d="M 106 84 Q 119 92 132 84" fill="none" stroke="#1e293b" stroke-width="4.2" stroke-linecap="round"></path>
      </g>

      <path d="M 100 90 L 97 100 L 103 101" fill="none" stroke="#1e293b" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"></path>

      <g class="tc-mouth-group">
        <path class="tc-mouth-smile" d="M 86 113 Q 100 124 114 113" fill="none" stroke="#1e293b" stroke-width="4.2" stroke-linecap="round"></path>
        <path class="tc-mouth-talk" d="M 88 112 Q 100 109 112 112 Q 111 127 100 127 Q 89 127 88 112 Z" fill="#ef4444" stroke="#1e293b" stroke-width="3.6" style="display:none;"></path>
        <ellipse class="tc-mouth-oh" cx="100" cy="118" rx="6.5" ry="8" fill="#ef4444" stroke="#1e293b" stroke-width="3.6" style="display:none;"></ellipse>
        <line class="tc-mouth-flat" x1="89" y1="116" x2="111" y2="116" stroke="#1e293b" stroke-width="4.2" stroke-linecap="round" style="display:none;"></line>
        <path class="tc-mouth-sad" d="M 87 121 Q 100 110 113 121" fill="none" stroke="#1e293b" stroke-width="4.2" stroke-linecap="round" style="display:none;"></path>
      </g>
    `;
    return svg;
  }

  class ToothCharacterInstance {
    constructor(container, options = {}) {
      this.container = typeof container === "string" ? document.querySelector(container) : container;
      if (!this.container) return;

      this.name = options.name || "Hammas-kamu";
      this.mood = "happy";
      this.eyesClosed = false;
      this.talkTimer = null;
      this.blinkTimer = null;
      this.idleTimer = null;

      this.render();
      this.bindEvents();
      this.startBlinkLoop();
      this.startIdleGestures();
      this.say(options.greeting || "Moi! Klikkaa minua tai vastaa tehtävään.", "happy", 1200);
    }

    render() {
      this.container.innerHTML = "";
      this.widget = document.createElement("div");
      this.widget.className = "tc-widget";

      this.stage = document.createElement("div");
      this.stage.className = "tc-stage";
      this.stage.title = "Klikkaa hahmoa jutellaksesi";

      this.svg = createSvgElement();
      this.stage.appendChild(this.svg);

      const bubbleWrap = document.createElement("div");
      bubbleWrap.className = "tc-bubble-wrap";

      const nameRow = document.createElement("div");
      nameRow.className = "tc-name-row";

      const nameEl = document.createElement("span");
      nameEl.className = "tc-name";
      nameEl.textContent = this.name;

      this.moodTag = document.createElement("span");
      this.moodTag.className = "tc-mood-tag";
      this.moodTag.textContent = "Iloinen";

      nameRow.appendChild(nameEl);
      nameRow.appendChild(this.moodTag);

      this.bubble = document.createElement("div");
      this.bubble.className = "tc-bubble";

      bubbleWrap.appendChild(nameRow);
      bubbleWrap.appendChild(this.bubble);

      this.widget.appendChild(this.stage);
      this.widget.appendChild(bubbleWrap);
      this.container.appendChild(this.widget);

      this.browL = this.svg.querySelector(".tc-brow-l");
      this.browR = this.svg.querySelector(".tc-brow-r");
      this.eyeLOpen = this.svg.querySelector(".tc-eye-l-open");
      this.eyeROpen = this.svg.querySelector(".tc-eye-r-open");
      this.eyeLClosed = this.svg.querySelector(".tc-eye-l-closed");
      this.eyeRClosed = this.svg.querySelector(".tc-eye-r-closed");
      this.pupilL = this.svg.querySelector(".tc-pupil-l");
      this.pupilR = this.svg.querySelector(".tc-pupil-r");

      this.mouthSmile = this.svg.querySelector(".tc-mouth-smile");
      this.mouthTalk = this.svg.querySelector(".tc-mouth-talk");
      this.mouthOh = this.svg.querySelector(".tc-mouth-oh");
      this.mouthFlat = this.svg.querySelector(".tc-mouth-flat");
      this.mouthSad = this.svg.querySelector(".tc-mouth-sad");
    }

    bindEvents() {
      const chatLines = [
        { text: "Muista katsoa sekä suomenkielinen että latinankielinen termi!", mood: "happy", gesture: "bounce" },
        { text: "Hmm... mietitäänpä rakenteen sijaintia kehossa.", mood: "thinking", gesture: "nod" },
        { text: "Hyvin menee! Pidetään oppimisputki yllä!", mood: "excited", gesture: "bounce" },
        { text: "Jos jumitat, paina AI-vinkki — autan mielelläni!", mood: "surprised", gesture: "nod" }
      ];
      let idx = 0;

      this.stage.addEventListener("click", () => {
        const line = chatLines[idx % chatLines.length];
        idx += 1;
        this.triggerGesture(line.gesture);
        this.say(line.text, line.mood, 1500);
      });
    }

    setEyesClosed(closed, leftOnly = false, rightOnly = false) {
      if (leftOnly) {
        this.eyeLOpen.style.display = closed ? "none" : "";
        this.eyeLClosed.style.display = closed ? "" : "none";
        return;
      }
      if (rightOnly) {
        this.eyeROpen.style.display = closed ? "none" : "";
        this.eyeRClosed.style.display = closed ? "" : "none";
        return;
      }
      this.eyesClosed = Boolean(closed);
      this.eyeLOpen.style.display = this.eyesClosed ? "none" : "";
      this.eyeROpen.style.display = this.eyesClosed ? "none" : "";
      this.eyeLClosed.style.display = this.eyesClosed ? "" : "none";
      this.eyeRClosed.style.display = this.eyesClosed ? "" : "none";
    }

    setMouth(mouthType) {
      this.mouthSmile.style.display = "none";
      this.mouthTalk.style.display = "none";
      this.mouthOh.style.display = "none";
      this.mouthFlat.style.display = "none";
      this.mouthSad.style.display = "none";

      if (mouthType === "talk") this.mouthTalk.style.display = "";
      else if (mouthType === "oh") this.mouthOh.style.display = "";
      else if (mouthType === "flat") this.mouthFlat.style.display = "";
      else if (mouthType === "sad") this.mouthSad.style.display = "";
      else this.mouthSmile.style.display = "";
    }

    setMood(mood) {
      this.mood = mood || "happy";

      const labels = {
        happy: "Iloinen",
        excited: "Innostunut",
        thinking: "Mietteliäs",
        surprised: "Yllättynyt",
        oops: "Harmistunut"
      };
      this.moodTag.textContent = labels[this.mood] || "Iloinen";

      if (this.mood === "excited") {
        this.browL.setAttribute("d", "M 68 61 Q 81 52 92 60");
        this.browR.setAttribute("d", "M 108 60 Q 119 52 132 61");
        this.setEyesClosed(false);
        this.setMouth("smile");
      } else if (this.mood === "thinking") {
        this.browL.setAttribute("d", "M 68 62 Q 81 58 92 65");
        this.browR.setAttribute("d", "M 108 58 Q 119 50 132 57");
        this.pupilL.setAttribute("cx", "86");
        this.pupilL.setAttribute("cy", "81");
        this.pupilR.setAttribute("cx", "121");
        this.pupilR.setAttribute("cy", "81");
        this.setEyesClosed(false);
        this.setMouth("flat");
      } else if (this.mood === "surprised") {
        this.browL.setAttribute("d", "M 68 58 Q 81 48 92 58");
        this.browR.setAttribute("d", "M 108 58 Q 119 48 132 58");
        this.pupilL.setAttribute("cx", "83");
        this.pupilL.setAttribute("cy", "84");
        this.pupilR.setAttribute("cx", "117");
        this.pupilR.setAttribute("cy", "84");
        this.setEyesClosed(false);
        this.setMouth("oh");
      } else if (this.mood === "oops") {
        this.browL.setAttribute("d", "M 68 61 Q 81 67 92 68");
        this.browR.setAttribute("d", "M 108 68 Q 119 67 132 61");
        this.pupilL.setAttribute("cx", "82");
        this.pupilL.setAttribute("cy", "86");
        this.pupilR.setAttribute("cx", "118");
        this.pupilR.setAttribute("cy", "86");
        this.setEyesClosed(false);
        this.setMouth("sad");
      } else {
        this.browL.setAttribute("d", "M 68 65 Q 81 57 92 63");
        this.browR.setAttribute("d", "M 108 63 Q 119 57 132 65");
        this.pupilL.setAttribute("cx", "83");
        this.pupilL.setAttribute("cy", "84");
        this.pupilR.setAttribute("cx", "117");
        this.pupilR.setAttribute("cy", "84");
        this.setEyesClosed(false);
        this.setMouth("smile");
      }
    }

    triggerGesture(gesture = "bounce") {
      this.stage.classList.remove("tc-bounce", "tc-shake", "tc-nod");
      void this.stage.offsetWidth;
      if (gesture === "shake") this.stage.classList.add("tc-shake");
      else if (gesture === "nod") this.stage.classList.add("tc-nod");
      else this.stage.classList.add("tc-bounce");
    }

    say(text, mood = null, durationMs = 1400) {
      if (mood) this.setMood(mood);
      this.bubble.textContent = text || "";

      if (this.talkTimer) clearInterval(this.talkTimer);
      let toggle = false;
      this.setMouth("talk");

      this.talkTimer = setInterval(() => {
        toggle = !toggle;
        this.setMouth(toggle ? "talk" : "oh");
      }, 150);

      setTimeout(() => {
        if (this.talkTimer) {
          clearInterval(this.talkTimer);
          this.talkTimer = null;
        }
        this.setMood(this.mood);
      }, Math.max(400, durationMs));
    }

    reactToAnswer(isCorrect, customMessage = "") {
      if (isCorrect) {
        this.triggerGesture("bounce");
        this.say(customMessage || "Mahtavaa! Juuri näin!", "excited", 1500);
      } else {
        this.triggerGesture("shake");
        this.say(customMessage || "Ei aivan vielä — kokeillaan uudelleen!", "oops", 1500);
      }
    }

    startBlinkLoop() {
      const scheduleNext = () => {
        const delay = 2400 + Math.random() * 2600;
        this.blinkTimer = setTimeout(() => {
          if (!this.talkTimer) {
            this.setEyesClosed(true);
            setTimeout(() => {
              this.setEyesClosed(false);
              scheduleNext();
            }, 150);
          } else {
            scheduleNext();
          }
        }, delay);
      };
      scheduleNext();
    }

    startIdleGestures() {
      const scheduleIdle = () => {
        const delay = 5500 + Math.random() * 4500;
        this.idleTimer = setTimeout(() => {
          if (!this.talkTimer && Math.random() < 0.65) {
            this.triggerGesture(Math.random() < 0.5 ? "nod" : "bounce");
          }
          scheduleIdle();
        }, delay);
      };
      scheduleIdle();
    }
  }

  window.ToothCharacter = {
    mount(container, options) {
      return new ToothCharacterInstance(container, options);
    }
  };
})();