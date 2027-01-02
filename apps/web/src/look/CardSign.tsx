/** The emergency card as a sign of 32 x 20, in the theme's colour (components.md section 6). The words stand beside it. */
export function CardSign() {
  return (
    <svg className="look-card-sign" width="32" height="20" viewBox="0 0 32 20" aria-hidden="true" focusable="false">
      <rect width="32" height="20" rx="3" />
      <path d={[0, 45, 90, 135].map((a) => { const c = Math.cos((a * Math.PI) / 180) * 6; const s = Math.sin((a * Math.PI) / 180) * 6; const f = (n: number) => Math.round(n * 100) / 100; return `M${f(11 - c)} ${f(10 - s)}a6 3 ${a} 1 0 ${f(2 * c)} ${f(2 * s)}a6 3 ${a} 1 0 ${f(-2 * c)} ${f(-2 * s)}`; }).join('')} />
    </svg>
  );
}
