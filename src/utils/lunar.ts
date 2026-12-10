const WEEKDAY_LONG_ZH = [
  '星期日',
  '星期一',
  '星期二',
  '星期三',
  '星期四',
  '星期五',
  '星期六',
];

/**
 * Formats traditional Chinese lunar month + day (e.g. "冬月初二", "腊月廿八", "正月初一")
 * using the built-in Intl Chinese calendar with zero external dependencies.
 */
export function formatChineseLunar(date: Date): string {
  try {
    const raw = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      dateStyle: 'long',
    }).format(date);
    // Example raw output: "2026丙午年十一月初二" or "2026丙午年闰六月十五"
    const yearEnd = raw.indexOf('年');
    let md = yearEnd >= 0 ? raw.slice(yearEnd + 1) : raw;
    md = md
      .replace(/^十一月/, '冬月')
      .replace(/^十二月/, '腊月')
      .replace(/^一月/, '正月')
      .replace(/^闰十一月/, '闰冬月')
      .replace(/^闰十二月/, '闰腊月')
      .replace(/^闰一月/, '闰正月');
    return md.trim();
  } catch {
    return '';
  }
}

/**
 * Formats full date line matching the calm editorial clock aesthetic:
 * e.g. "2026年12月10日 冬月初二 星期四"
 */
export function formatClockDateLine(date: Date): string {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const weekday = WEEKDAY_LONG_ZH[date.getDay()];
  const lunar = formatChineseLunar(date);
  return lunar ? `${y}年${m}月${d}日  ${lunar}  ${weekday}` : `${y}年${m}月${d}日  ${weekday}`;
}
