/*
 * Phần câu hỏi củng cố. Mỗi lần bấm → (hoặc Space): hiện câu hỏi, bấm tiếp: hiện đáp án.
 * Có thể bấm chuột vào một phương án để chọn; bấm đúng/sai đều có tiếng riêng rồi hiện đáp án.
 * Các bước được điều khiển bằng fragment rỗng .quiz-step để nút lùi ← vẫn dùng được.
 */
(function () {
  'use strict';
  window.SeaQuiz = {
    attach(Reveal) {
      const slide = document.getElementById('quiz');
      if (!slide) return;
      const box = slide.querySelector('.quiz');
      const qs = [...box.querySelectorAll('.q')];
      const dots = [...slide.querySelectorAll('.quiz-dots i')];
      let step = -1;

      const sound = (name) => { if (window.SeaSound) window.SeaSound.play(name); };

      function render(forward) {
        const n = slide.querySelectorAll('.quiz-step.visible').length;
        if (n === step) return;
        step = n;
        const qi = Math.min(qs.length - 1, Math.floor(step / 2));
        const shown = step % 2 === 1;
        qs.forEach((q, i) => {
          q.classList.toggle('active', i === qi);
          q.classList.toggle('revealed', i === qi && shown);
          if (i !== qi || !shown) q.querySelectorAll('.opt').forEach((o) => o.classList.remove('picked'));
        });
        dots.forEach((d, i) => { d.classList.toggle('on', i === qi); d.classList.toggle('done', i < qi); });
        if (!forward) return;
        const q = qs[qi];
        if (!shown) sound('pop');
        else {
          const picked = q.querySelector('.opt.picked');
          sound(picked && !picked.classList.contains('correct') ? 'wrong' : 'correct');
        }
      }

      qs.forEach((q) => {
        q.querySelectorAll('.opt').forEach((o) => {
          o.addEventListener('click', () => {
            if (!q.classList.contains('active') || q.classList.contains('revealed')) return;
            o.classList.add('picked');
            Reveal.nextFragment();
          });
        });
      });

      Reveal.on('fragmentshown', (e) => { if (slide.contains(e.fragment)) render(true); });
      Reveal.on('fragmenthidden', (e) => { if (slide.contains(e.fragment)) render(false); });
      Reveal.on('slidechanged', (e) => { if (e.currentSlide === slide) { step = -1; render(false); } });
      Reveal.on('ready', (e) => { if (e.currentSlide === slide) render(false); });
      render(false);
    }
  };
})();
