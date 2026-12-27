import { memorial, today } from "../data/notes";

const input = document.querySelector<HTMLInputElement>("#death")!;
const msg = document.querySelector<HTMLElement>("#deathMsg")!;
const fmt = (d: string) => new Date(`${d}T00:00`).toLocaleDateString("uk", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

input.max = today();
input.addEventListener("input", () => {
  // рік ще вводять (0002) або дата в майбутньому
  const ok = input.value >= "1900-01-01" && input.value <= today();
  const days = ok ? memorial(input.value, today()) : null;
  msg.textContent = !input.value || ok ? "" : "Перевірте дату: вона має бути не пізніше сьогодні.";
  document.querySelectorAll<HTMLElement>("[data-when]").forEach((card) => {
    const day = days?.[card.dataset.when as "ninth"];
    const button = card.querySelector<HTMLButtonElement>("button")!;
    const out = card.querySelector<HTMLElement>("output")!;
    out.textContent = day ? fmt(day) : "";
    card.classList.toggle("on", !!day);
    button.hidden = !day || day < today();
    card.querySelector<HTMLElement>(".past")!.hidden = !day || day >= today();
    button.dataset.day = day ?? "";
  });
});
