async function main() {
  const html = await (await fetch("http://localhost:3000/login")).text();
  const form = html.slice(html.indexOf("<form"), html.indexOf("</form>"));
  console.log(form.slice(0, 900));
  const hidden = [...form.matchAll(/<input[^>]*type="hidden"[^>]*>/g)].map((m) => m[0]);
  console.log(hidden);
}
main();
