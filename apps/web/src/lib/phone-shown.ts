/** "+966566668818" as the site prints a number everywhere: "+966 56 666 8818". */
export function showPhone(p: string): string {
  const m = /^\+966(5\d)(\d{3})(\d{4})$/.exec(p.replace(/\s/g, ""));
  return m ? `+966 ${m[1]} ${m[2]} ${m[3]}` : p;
}
