import { t } from "../i18n/index.js";
import { profiles, sameProfile } from "./connections.js";

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text || "";
  if (className) node.className = className;
  return node;
}

function button(label, action, icon) {
  const node = element("button", icon ? "" : t(label));
  if (icon) {
    node.title = t(label);
    node.setAttribute("aria-label", node.title);
    node.append(icon);
  }
  node.onclick = action;
  return node;
}

export function renderProfileList(container, active, actions) {
  const saved = profiles();
  const groups = new Map();
  container.replaceChildren();
  const entries = saved.filter(item => !sameProfile(item, active));
  if (active) entries.unshift(active);
  for (const profile of entries) {
    const current = profile === active;
    const stored = current ? saved.find(item => sameProfile(item, active)) : profile;
    if (!groups.has(profile.endpoint)) {
      const group = element("div", "", "sheet");
      groups.set(profile.endpoint, group);
      container.append(element("h2", profile.endpoint), group);
    }
    const name = profile.access?.username || profile.username;
    const title = profile.name || name || profile.key.slice(0, 8);
    const row = element("div", "", "profile-row");
    row.toggleAttribute("data-current", current);
    const avatar = element("span", Array.from(title)[0].toUpperCase(), "profile-avatar");
    avatar.setAttribute("aria-hidden", "true");
    const info = element("div", "", "profile-info");
    info.append(element("strong", title));
    const details = element("small");
    const status = element("small");
    status.setAttribute("role", "status");
    function describe(access) {
      details.textContent = [access?.username || name, t(access?.role || profile.role || ""),
        profile.key.slice(0, 8), !profile.token && t("Token required"),
        current && !stored?.token && t("Session only")]
        .filter(value => value && value !== title).join(" · ");
    }
    describe(profile.access);
    info.append(details);
    if (current) info.append(element("small", t("Current session"), "current-label"));
    info.append(status);
    const tools = element("div", "", "profile-tools");
    tools.append(button(current ? "Back to workspace" : "Switch user", () => actions.switchUser(profile)));
    if (profile.token) {
      const check = button("Check permissions", async () => {
        check.disabled = true;
        status.textContent = t("Checking…");
        delete status.dataset.tone;
        try {
          const access = await actions.check(profile);
          describe(access);
          status.textContent = t(access.role ? "Permissions checked" : "Role unknown");
        } catch (error) {
          status.dataset.tone = "error";
          status.textContent = t("Permission check failed") + " · " + error.message;
        } finally {
          check.disabled = false;
        }
      }, actions.icon("shield"));
      tools.append(check);
    }
    tools.append(button("Edit", () => actions.edit(profile), actions.icon("edit")));
    if (stored) tools.append(button("Forget", () => actions.forget(stored), actions.icon("remove")));
    row.append(avatar, info, tools);
    groups.get(profile.endpoint).append(row);
  }
}
