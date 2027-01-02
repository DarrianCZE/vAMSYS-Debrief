import { h } from '../js/dom.js';
import { fitTwoLines, sized } from '../js/shapes.js';

export default {
  tones: ['primary', 'white', 'secondary'],
  seconds: null, // waits for a tap
  interactive: true,
  render(root, data, ctx) {
    const { t } = ctx;
    let timer = null;
    const mark = (buttons) => buttons.forEach((b, i) => b.classList.add(i === data.answer ? 'is-right' : 'is-other'));
    const answer = h('p', { class: 'lead answer', role: 'status' }, t('guess.hint'));
    const buttons = data.options.map((name, i) =>
      sized('button', 'choice', fitTwoLines(name, 34, 262), name));
    buttons.forEach((button, i) => {
      button.type = 'button';
      button.addEventListener('click', () => {
        if (timer) return;
        const right = i === data.answer;
        buttons.forEach((b) => b.setAttribute('aria-disabled', 'true'));
        mark(buttons);
        button.classList.add('is-chosen');
        answer.textContent = right ? t('guess.right') : t('guess.wrong', { aircraft: data.options[data.answer] });
        timer = setTimeout(ctx.next, 2600);
      });
    });
    if (ctx.still) {
      // On paper nobody can guess, so show the answer.
      mark(buttons);
      answer.textContent = t('guess.answer', { aircraft: data.options[data.answer] });
    }
    root.append(h('div', { class: 'body' },
      h('h1', { class: 'heading' }, t('guess.heading')),
      h('div', { class: ctx.colours.wrong ? 'choices has-wrong' : 'choices' }, buttons),
      answer));
    return () => clearTimeout(timer);
  },
  describe: (data, { t }) => t('guess.heading'),
};
