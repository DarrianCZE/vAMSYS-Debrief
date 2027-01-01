import { h } from '../js/dom.js';
import { fitTwoLines, sized } from '../js/shapes.js';

export default {
  tones: ['primary', 'white', 'secondary'],
  seconds: null, // waits for a tap
  interactive: true,
  render(root, data, ctx) {
    const { t } = ctx;
    let timer = null;
    const answer = h('p', { class: 'lead answer', role: 'status' }, t('guess.hint'));
    const buttons = data.options.map((name, i) =>
      sized('button', 'choice', fitTwoLines(name, 34, 262), name));
    buttons.forEach((button, i) => {
      button.type = 'button';
      button.addEventListener('click', () => {
        if (timer) return;
        const right = i === data.answer;
        buttons.forEach((b, j) => {
          b.setAttribute('aria-disabled', 'true');
          b.classList.add(j === data.answer ? 'is-right' : 'is-other');
        });
        button.classList.add('is-chosen');
        answer.textContent = right ? t('guess.right') : t('guess.wrong', { aircraft: data.options[data.answer] });
        timer = setTimeout(ctx.next, 2600);
      });
    });
    root.append(h('div', { class: 'body' },
      h('h1', { class: 'heading' }, t('guess.heading')),
      h('div', { class: 'choices' }, buttons),
      answer));
    return () => clearTimeout(timer);
  },
  describe: (data, { t }) => t('guess.heading'),
};
