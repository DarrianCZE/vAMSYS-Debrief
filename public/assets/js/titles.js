// The pilot title, with the VA's own name for it if there is one.
export const titleName = (title, t) => title.name ?? t(`title.${title.rule}`);
export const titleText = (title, { t, percent }) => t(`title.${title.rule}.text`, { percent: title.percent === null ? '' : percent(title.percent) });
