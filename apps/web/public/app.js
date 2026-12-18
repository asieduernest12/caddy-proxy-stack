const $ = (selector) => document.querySelector(selector);

function setBadge(selector, text, state) {
  const node = $(selector);
  node.textContent = text;
  node.className = `badge ${state}`;
}

async function getJson(url) {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  const body = await response.json();
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return body;
}

async function loadHealth() {
  try {
    const data = await getJson("/api/health");
    setBadge("#api-status", "ok", "ok");
    $("#api-health").textContent = JSON.stringify(data, null, 2);
  } catch (error) {
    setBadge("#api-status", "failed", "fail");
    $("#api-health").textContent = String(error);
  }
}

async function loadHello() {
  try {
    const data = await getJson("/api/hello?name=Atlas");
    setBadge("#hello-status", "ok", "ok");
    $("#api-hello").textContent = JSON.stringify(data, null, 2);
  } catch (error) {
    setBadge("#hello-status", "failed", "fail");
    $("#api-hello").textContent = String(error);
  }
}

function connectEvents() {
  const list = $("#events");
  const source = new EventSource("/events");

  source.onopen = () => setBadge("#events-status", "live", "ok");

  source.onmessage = (event) => {
    let payload;
    try {
      payload = JSON.parse(event.data);
    } catch {
      payload = { raw: event.data };
    }
    const item = document.createElement("li");
    item.textContent = JSON.stringify(payload);
    list.prepend(item);
    while (list.children.length > 6) list.lastElementChild.remove();
  };

  source.onerror = () => setBadge("#events-status", "reconnecting", "pending");
}

function runChecks() {
  setBadge("#api-status", "checking", "pending");
  setBadge("#hello-status", "checking", "pending");
  $("#api-health").textContent = "GET /api/health";
  $("#api-hello").textContent = "GET /api/hello?name=Atlas";
  loadHealth();
  loadHello();
}

$("#origin").textContent = window.location.origin;
$("#refresh").addEventListener("click", runChecks);
runChecks();
connectEvents();
