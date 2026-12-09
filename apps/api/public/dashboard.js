const byId = (id) => document.getElementById(id);
const picker = byId("race");
const status = byId("status");
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
const flightFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "UTC",
});
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "UTC",
});
let dashboard;
let previousPayload;
let pinnedRace = new URL(location.href).searchParams.get("race");

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function showRace() {
  const race =
    dashboard.races.find((item) => item.id === pinnedRace) ?? latestRace();
  byId("registered").textContent = race?.registered ?? "—";
  byId("returned").textContent = race?.standings.length ?? "—";
  byId("unresolved").textContent = race?.unresolved ?? "—";
  byId("release").textContent = race
    ? `Released ${dateFormat.format(Number(race.releaseMs))} UTC`
    : "";
  byId("empty").textContent = race
    ? "Awaiting the first verified return."
    : "Waiting for a race registration.";
  byId("empty").hidden = Boolean(race?.standings.length);
  byId("clock-note").hidden = !race?.unresolved;
  byId("clock-note").lastElementChild.textContent = race?.unresolved
    ? `${race.unresolved} ${race.unresolved === 1 ? "arrival awaits" : "arrivals await"} timer clock verification.`
    : "";
  const rows = (race?.standings ?? []).map(({ ring, loft, speed }, index) => {
    const row = document.createElement("tr");
    const position = row.insertCell();
    position.append(
      element("span", "place", String(index + 1).padStart(2, "0")),
    );
    const [metres, cents] = speed.split(".");
    const formatted = `${BigInt(metres).toLocaleString("en-GB")}.${cents}`;
    row.append(
      element("td", "ring", ring),
      element("td", "loft", loft),
      element("td", "numeric speed", formatted),
    );
    return row;
  });
  byId("rows").replaceChildren(...rows);
}

function latestRace() {
  return (
    dashboard.races.find((race) => race.id.startsWith("sim-live-")) ??
    dashboard.races[0]
  );
}

function raceLabel(race) {
  if (!race.id.startsWith("sim-live-")) return race.id;
  return `Flight · ${flightFormat.format(Number(race.releaseMs))} UTC`;
}

function showDashboard(data) {
  dashboard = data;
  byId("race-count").textContent =
    `${data.races.length} registered ${data.races.length === 1 ? "race" : "races"}`;
  const latest = latestRace();
  const options = data.races.map(
    (race) => new Option(raceLabel(race), race.id),
  );
  picker.replaceChildren(
    new Option(
      latest ? `Follow latest · ${raceLabel(latest)}` : "No races yet",
      "",
    ),
    ...options,
  );
  picker.disabled = !latest;
  picker.value = data.races.some((race) => race.id === pinnedRace)
    ? pinnedRace
    : "";
  showRace();
  const lofts = data.lofts.map(({ loft, registered, returned }) => {
    const percent = Math.round((returned * 100) / registered);
    const item = document.createElement("li");
    const track = element("span", "track", "");
    const fill = element("span", "fill", "");
    fill.style.width = `${percent}%`;
    track.append(fill);
    const ratio = element("span", "ratio", `${returned}/${registered}`);
    ratio.title = `${returned} verified returns from ${registered} entries`;
    item.append(
      element("span", "loft-name", loft),
      track,
      ratio,
      element("span", "percent", `${percent}%`),
    );
    return item;
  });
  byId("lofts").replaceChildren(...lofts);
  byId("loft-description").textContent = lofts.length
    ? "Verified returns as a share of entries across all stored races."
    : "Loft return rates appear once a race has registered entries.";
}

picker.addEventListener("change", () => {
  pinnedRace = picker.value || null;
  const url = new URL(location.href);
  if (pinnedRace) url.searchParams.set("race", pinnedRace);
  else url.searchParams.delete("race");
  history.replaceState(null, "", url);
  showRace();
});

async function refresh() {
  try {
    const response = await fetch("/dashboard/data", {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.text();
    if (payload !== previousPayload) {
      showDashboard(JSON.parse(payload));
      previousPayload = payload;
    }
    status.className = "status live";
    status.lastElementChild.textContent = "Live";
    byId("error").hidden = true;
    byId("updated").textContent =
      `Updated ${timeFormat.format(new Date())} UTC`;
  } catch {
    status.className = "status stale";
    status.lastElementChild.textContent = "Offline";
    byId("error").hidden = false;
    byId("error").textContent = dashboard
      ? "Connection interrupted. Showing the last received standings. Retrying…"
      : "Could not load race data. Retrying…";
    if (!dashboard) {
      picker.replaceChildren(new Option("Races unavailable", ""));
      byId("empty").textContent = "Standings unavailable.";
    }
  } finally {
    setTimeout(refresh, 5000);
  }
}
refresh();
