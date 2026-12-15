import { bodyEditor } from "./form.js";
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
function el(tag, value, className) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (className) node.className = className;
  return node;
}
const pages = {
  jobs: ["作业队列", "JOB QUEUE", "slurm", "jobs"],
  nodes: ["计算节点", "COMPUTE NODES", "slurm", "nodes"],
  partitions: ["分区", "PARTITIONS", "slurm", "partitions"],
  accounts: ["账户管理", "", "slurmdb", "accounts"],
  users: ["用户管理", "", "slurmdb", "users"],
  associations: ["账户关联", "ACCOUNT LIMITS", "slurmdb", "associations"],
  reservations: ["资源预留"],
  licenses: ["许可证"],
  shares: ["公平共享"],
  history: ["作业历史"],
  qos: ["服务质量"],
  clusters: ["集群管理"],
  instances: ["节点实例"],
  tres: ["可跟踪资源"],
  wckeys: ["工作负载标识"],
  controller: ["调度控制器"],
  database: ["记账服务"],
  hostlists: ["节点列表工具"],
};
const resourceActions = {
  "GET slurm/jobs": ["jobs", "查询作业"],
  "DELETE slurm/jobs": ["jobs", "批量取消作业"],
  "GET slurm/job/{}": ["jobs", "查看作业"],
  "POST slurm/job/{}": ["jobs", "修改作业"],
  "DELETE slurm/job/{}": ["jobs", "取消指定作业"],
  "POST slurm/job/submit": ["jobs", "提交作业"],
  "POST slurm/job/allocate": ["jobs", "申请资源分配"],
  "GET slurm/jobs/state": ["jobs", "查询作业状态"],
  "POST slurm/jobs/requeue": ["jobs", "批量重新排队"],
  "GET slurm/job/{}/requeue": ["jobs", "重新排队"],
  "GET slurm/resources/{}": ["jobs", "查看作业资源"],
  "GET slurm/nodes": ["nodes", "查询节点"],
  "POST slurm/nodes": ["nodes", "批量修改节点"],
  "GET slurm/node/{}": ["nodes", "查看节点"],
  "POST slurm/node/{}": ["nodes", "修改节点"],
  "DELETE slurm/node/{}": ["nodes", "删除节点"],
  "POST slurm/new/node": ["nodes", "创建动态节点"],
  "GET slurm/partitions": ["partitions", "查询分区"],
  "POST slurm/partitions": ["partitions", "保存分区"],
  "GET slurm/partition/{}": ["partitions", "查看分区"],
  "DELETE slurm/partition/{}": ["partitions", "删除分区"],
  "GET slurm/reservations": ["reservations", "查询预留"],
  "POST slurm/reservations": ["reservations", "批量保存预留"],
  "POST slurm/reservation": ["reservations", "创建或更新预留"],
  "GET slurm/reservation/{}": ["reservations", "查看预留"],
  "DELETE slurm/reservation/{}": ["reservations", "删除预留"],
  "GET slurm/licenses": ["licenses", "查看许可证"],
  "GET slurm/shares": ["shares", "查看公平共享份额"],
  "GET slurm/ping": ["controller", "检查控制器"],
  "GET slurm/diag": ["controller", "调度统计"],
  "GET slurm/conf": ["controller", "控制器配置"],
  "GET slurm/reconfigure": ["controller", "重载控制器配置"],
  "GET slurmdb/accounts": ["accounts", "查询账户"],
  "POST slurmdb/accounts": ["accounts", "保存账户"],
  "GET slurmdb/account/{}": ["accounts", "查看账户"],
  "DELETE slurmdb/account/{}": ["accounts", "删除账户"],
  "POST slurmdb/accounts_association": ["accounts", "创建账户及关联"],
  "GET slurmdb/users": ["users", "查询用户"],
  "POST slurmdb/users": ["users", "保存用户"],
  "GET slurmdb/user/{}": ["users", "查看用户"],
  "DELETE slurmdb/user/{}": ["users", "删除用户"],
  "POST slurmdb/users_association": ["users", "创建用户及关联"],
  "GET slurmdb/associations": ["associations", "查询账户关联"],
  "POST slurmdb/associations": ["associations", "保存账户关联"],
  "DELETE slurmdb/associations": ["associations", "批量移除关联"],
  "GET slurmdb/association": ["associations", "查看指定关联"],
  "DELETE slurmdb/association": ["associations", "移除指定关联"],
  "GET slurmdb/qos": ["qos", "查询服务质量"],
  "POST slurmdb/qos": ["qos", "保存服务质量策略"],
  "GET slurmdb/qos/{}": ["qos", "查看服务质量策略"],
  "DELETE slurmdb/qos/{}": ["qos", "删除服务质量策略"],
  "GET slurmdb/clusters": ["clusters", "查询集群"],
  "POST slurmdb/clusters": ["clusters", "保存集群"],
  "GET slurmdb/cluster/{}": ["clusters", "查看集群"],
  "DELETE slurmdb/cluster/{}": ["clusters", "删除集群"],
  "GET slurmdb/jobs": ["history", "查询历史作业"],
  "POST slurmdb/jobs": ["history", "批量修改历史记录"],
  "GET slurmdb/job/{}": ["history", "查看历史作业"],
  "POST slurmdb/job/{}": ["history", "修改历史作业"],
  "GET slurmdb/instances": ["instances", "查询节点实例"],
  "GET slurmdb/instance": ["instances", "查看节点实例"],
  "GET slurmdb/tres": ["tres", "查询可跟踪资源"],
  "POST slurmdb/tres": ["tres", "保存可跟踪资源"],
  "GET slurmdb/wckeys": ["wckeys", "查询工作负载标识"],
  "POST slurmdb/wckeys": ["wckeys", "保存工作负载标识"],
  "GET slurmdb/wckey/{}": ["wckeys", "查看工作负载标识"],
  "DELETE slurmdb/wckey/{}": ["wckeys", "删除工作负载标识"],
  "GET slurmdb/diag": ["database", "记账服务统计"],
  "GET slurmdb/ping": ["database", "检查记账服务"],
  "GET slurmdb/conf": ["database", "守护进程配置"],
  "GET slurmdb/config": ["database", "读取记账配置"],
  "POST slurmdb/config": ["database", "应用记账配置"],
  "POST util/hostnames": ["hostlists", "展开节点列表"],
  "POST util/hostlist": ["hostlists", "压缩节点列表"],
};
function describe(op) {
  const key =
    op.method +
    " " +
    op.path
      .replace("/" + op.version + "/", "/")
      .replace(/^\/|\/$/g, "")
      .replace(/\{[^}]+\}/g, "{}");
  const entry = resourceActions[key];
  if (entry)
    return {
      page: entry[0],
      title: entry[1],
      confirm: op.method !== "GET" || /reconfigure|requeue/.test(key),
    };
  const group = op.path.split("/")[1];
  return {
    page:
      group === "slurmdb"
        ? "database"
        : group === "util"
          ? "hostlists"
          : "controller",
    title: op.op.summary || op.op.operationId,
    confirm: true,
  };
}
function pageOperations(page) {
  const unique = new Map();
  for (const op of operations) {
    if (describe(op).page !== page) continue;
    const key =
      op.method + op.path.replace(op.version, "").replace(/\{[^}]+\}/g, "{}");
    if (!unique.has(key)) unique.set(key, op);
  }
  return [...unique.values()];
}
let forwarding = false,
  connection,
  current,
  spec,
  operations = [],
  selected,
  data = [],
  seq = 0;
function feedback(node, value, tone = "info") {
  node.textContent = value;
  node.dataset.tone = tone;
}
const message = (value, tone) => feedback($("#message"), value, tone);

function clearLoginError() {
  const note = $("#loginFeedback");
  feedback(note, "");
  for (const field of $$("#login [aria-invalid]")) {
    field.removeAttribute("aria-invalid");
    field.removeAttribute("aria-describedby");
  }
}
function showLoginError(field, value) {
  const note = $("#loginFeedback");
  (field.closest(".clear-field") || field).after(note);
  field.setAttribute("aria-invalid", "true");
  field.setAttribute("aria-describedby", note.id);
  feedback(note, value, "error");
  field.focus({ preventScroll: true });
  note.scrollIntoView({ block: "nearest" });
}
function taskFeedback(value, tone) {
  const note = $("#taskMessage");
  feedback(note, value, tone);
  if (value) note.scrollIntoView({ block: "nearest" });
}
const state = (value) =>
  Array.isArray(value) ? value.join(", ") : (value ?? "—");
const number = (v) => (typeof v === "number" ? v : v?.set ? v.number : "—");
const maxJobs = (row) => number(row.max?.jobs?.active);

function preference(key, fallback) {
  try {
    return localStorage.getItem("slurm-panel." + key) || fallback;
  } catch {
    return fallback;
  }
}
let language = preference("language", "zh-CN") === "en" ? "en" : "zh-CN";
const english = {
  作业名称: "Job name",
  "时限（分钟）": "Time limit (minutes)",
  备注: "Comment",
  其他作业参数: "Other job settings",
  没有需要保存的修改: "No changes to save",
  无限制: "Unlimited",
  "请填写新的时限（分钟）": "Enter a new time limit in minutes",
  保存修改: "Save changes",
  可用特性: "Available features",
  活动特性: "Active features",
  节点权重: "Node weight",
  状态原因: "State reason",
  "用逗号分隔": "Separate with commas",
  资源与运维: "Resources & operations",
  更多筛选条件: "More filters",
  "浏览器阻止了标签页存储，刷新后需要重新连接。":
    "Tab storage is unavailable. Reconnect after refreshing.",
  "刷新会恢复当前连接。仅在自己的设备上记住令牌。":
    "Refresh restores this connection. Only remember tokens on your own device.",
  "接口允许匿名读取，无法确认令牌有效性":
    "The endpoints allow anonymous reads; token validity could not be verified.",
  探测: "Detect",
  "固定 API 版本": "Pin API version",
  高级选项: "Advanced options",
  "探测中…": "Checking…",
  令牌格式无效: "Invalid JWT format",
  "令牌已过期，请生成新令牌后粘贴到这里。": "Token expired. Generate a new token and paste it here.",
  令牌尚未生效: "Token is not yet valid",
  服务端拒绝认证: "Authentication rejected",
  权限不足: "Insufficient permission",
  "无法连接集群，请检查地址、网络或跨域设置":
    "Cannot reach the cluster. Check the endpoint, network or CORS settings.",
  服务端已接受令牌: "Token accepted by server",
  过期时间: "Expires",
  没有可用于校验的只读操作: "No read-only operation available for validation",
  优先级: "Priority",
  显示列: "Columns",
  重置筛选: "Reset filters",
  提交时间: "Submitted",
  全部: "All",
  分配节点: "Allocated nodes",
  数量: "Count",
  类型: "Type",
  已用: "Used",
  可用: "Free",
  总数: "Total",
  时间限制: "Time limit",
  开始时间: "Start time",
  结束时间: "End time",
  值类型: "Value type",
  字段名: "Field name",
  字段名重复: "Duplicate field name",
  查询作业: "Search jobs",
  批量取消作业: "Cancel matching jobs",
  查看作业: "View job",
  修改作业: "Update job",
  取消指定作业: "Cancel job by ID",
  提交作业: "Submit job",
  申请资源分配: "Allocate resources",
  查询作业状态: "Check job states",
  批量重新排队: "Requeue jobs",
  重新排队: "Requeue job",
  查看作业资源: "View allocated resources",
  维护下线: "Drain",
  恢复上线: "Resume",
  下线原因: "Drain reason",
  当前状态: "Current state",
  "停止分配新作业，已在运行的作业可继续完成。": "Stop assigning new jobs and let running jobs finish.",
  "请求恢复调度。节点能否接收作业取决于控制器和节点健康状态。": "Request a return to scheduling. Availability depends on the controller and node health.",
  "状态更新请求已受理。": "State update request accepted.",
  "请填写下线原因。": "Enter a drain reason.",
  高级: "Advanced",
  选择参数: "Select a parameter",
  返回工作区: "Back to workspace",
  断开连接: "Disconnect",
  清空输入: "Clear input",
  "正在打开面板…": "Opening panel…",
  "正在恢复连接…": "Restoring connection…",
  查询节点: "Search nodes",
  批量修改节点: "Update nodes",
  查看节点: "View node",
  修改节点: "Update node",
  删除节点: "Delete node",
  创建动态节点: "Create dynamic node",
  查询分区: "Search partitions",
  保存分区: "Save partitions",
  查看分区: "View partition",
  删除分区: "Delete partition",
  查询预留: "Search reservations",
  批量保存预留: "Save reservations",
  创建或更新预留: "Create or update reservation",
  查看预留: "View reservation",
  删除预留: "Delete reservation",
  查看许可证: "View licenses",
  查看公平共享份额: "View fair-share allocations",
  检查控制器: "Check controller",
  调度统计: "Scheduler statistics",
  控制器配置: "Controller configuration",
  重载控制器配置: "Reload controller configuration",
  查询账户: "Search accounts",
  保存账户: "Save accounts",
  查看账户: "View account",
  删除账户: "Delete account",
  创建账户及关联: "Create account with associations",
  查询用户: "Search users",
  保存用户: "Save users",
  查看用户: "View user",
  删除用户: "Delete user",
  创建用户及关联: "Create user with associations",
  查询账户关联: "Search associations",
  保存账户关联: "Save associations",
  批量移除关联: "Remove matching associations",
  查看指定关联: "View association",
  移除指定关联: "Remove association",
  查询服务质量: "Search QoS policies",
  保存服务质量策略: "Save QoS policies",
  查看服务质量策略: "View QoS policy",
  删除服务质量策略: "Delete QoS policy",
  查询集群: "Search clusters",
  保存集群: "Save clusters",
  查看集群: "View cluster",
  删除集群: "Delete cluster",
  查询历史作业: "Search job history",
  批量修改历史记录: "Update job records",
  查看历史作业: "View job record",
  修改历史作业: "Update job record",
  查询节点实例: "Search node instances",
  查看节点实例: "View node instance",
  查询可跟踪资源: "Search trackable resources",
  保存可跟踪资源: "Save trackable resources",
  查询工作负载标识: "Search workload keys",
  保存工作负载标识: "Save workload keys",
  查看工作负载标识: "View workload key",
  删除工作负载标识: "Delete workload key",
  记账服务统计: "Accounting statistics",
  检查记账服务: "Check accounting service",
  守护进程配置: "Daemon configuration",
  读取记账配置: "View accounting configuration",
  应用记账配置: "Apply accounting configuration",
  展开节点列表: "Expand hostlist",
  压缩节点列表: "Compress hostnames",
  资源预留: "Reservations",
  许可证: "Licenses",
  公平共享: "Fair share",
  作业历史: "Job history",
  服务质量: "Quality of service",
  集群管理: "Clusters",
  节点实例: "Node instances",
  可跟踪资源: "Trackable resources",
  工作负载标识: "Workload keys",
  调度控制器: "Controller",
  记账服务: "Accounting service",
  节点列表工具: "Hostlist tools",
  完成: "Done",
  操作结果: "Result",
  关闭: "Close",
  未返回记录: "No records returned",
  查看: "View",
  保存: "Save",
  操作成功: "Operation completed",
  作业脚本: "Job script",
  筛选条件: "Filters",
  目标与更改: "Target and changes",
  账户管理: "Accounts",
  用户管理: "Users",
  账户关联: "Associations",
  创建: "Create",
  编辑: "Edit",
  删除: "Delete",
  组织: "Organization",
  说明: "Description",
  默认账户: "Default account",
  权限: "Privileges",
  成员关联: "Memberships",
  账户总数: "Total accounts",
  用户总数: "Total users",
  作业提交: "Submit job",
  节点更新: "Update nodes",
  分区更新: "Update partitions",
  记录详情: "Record details",
  作业详情: "Job details",
  节点详情: "Node details",
  集群详情: "Cluster details",
  关联不可用: "Associations unavailable",
  无集群关联: "No cluster association",
  成员: "Member",
  返回列表: "Back to list",
  自动探测: "Auto-detect",
  可用版本: "Available versions",
  字段表单: "Form",
  添加字段: "Add field",
  添加项目: "Add item",
  移除: "Remove",
  请输入有效数字: "Enter a valid number",
  结果: "Results",
  账户及关联: "Create account with associations",
  添加用户关联: "Add user with associations",
  更多操作: "More operations",
  无法解析链接中的地址: "Invalid endpoint in link",
  修改: "Update",
  记录: "Records",

  工作区: "Workspace",
  主导航: "Main navigation",
  集群管理: "Cluster management",
  尚未连接集群: "No cluster connected",
  未连接: "Offline",
  已连接: "Connected",
  作业队列: "Job queue",
  计算节点: "Compute nodes",
  分区: "Partitions",
  账户与限额: "Accounts & limits",
  连接设置: "Connection settings",
  连接集群: "Connect to cluster",
  "输入 slurmrestd 的地址与令牌，打开集群工作区。":
    "Enter your slurmrestd endpoint and token to open the workspace.",
  "集群地址（API endpoint）": "API endpoint",
  "访问令牌（JWT）": "Access token (JWT)",
  记住集群地址: "Remember endpoint",
  记住此地址的令牌: "Remember token for this endpoint",
  "勾选后在此浏览器保存。仅在自己的设备上记住令牌。":
    "Settings are saved in this browser. Only remember tokens on your own device.",
  复制命令: "Copy command",
  生成访问令牌: "Generate an access token",
  令牌有效期: "Token lifetime",
  "24 小时": "24 hours",
  "长期（无限期）": "Long-term (no expiry)",
  刷新: "Refresh",
  筛选列表: "Filter list",
  搜索当前列表: "Search this list",
  筛选接口: "Filter endpoints",
  "搜索路径、方法或说明": "Search path, method or description",
  "API 版本": "API version",
  响应: "Response",
  每用户同时运行作业数: "Concurrent running jobs per user",
  返回: "Back",
  确认: "Confirm",
  浅色: "Light",
  暗色: "Dark",
  跟随系统: "System",
  界面语言: "Language",
  主题: "Theme",
  "请输入不含凭据、查询参数的 HTTP(S) 地址。":
    "Enter an HTTP(S) URL without credentials or a query string.",
  "浏览器未允许清除保存的数据。": "The browser could not clear the saved data.",
  "连接成功，但浏览器未允许保存所选连接信息。":
    "Connected, but the browser could not save these settings.",
  "无效的 API 请求": "Invalid API request",
  " · 响应并非 JSON，请核对 API endpoint。":
    " · Expected JSON. Check the API endpoint.",
  已复制: "Copied",
  请手动复制: "Copy manually",
  "地址已更改，请输入该集群的令牌。": "The endpoint changed. Enter its token.",
  "未发现支持的 Slurm OpenAPI 接口。":
    "No supported Slurm OpenAPI operations found.",
  "正在读取…": "Loading…",
  "此 endpoint 未提供该接口。": "This endpoint does not expose this operation.",
  "返回数据格式不符合接口定义。": "The response does not match the API schema.",
  "作业 ID": "Job ID",
  名称: "Name",
  用户: "User",
  账户: "Account",
  状态: "State",
  等待原因: "Reason",
  操作: "Actions",
  节点: "Node",
  "CPU 核数": "CPUs",
  "已分配 CPU": "Allocated CPUs",
  "内存 (MiB)": "Memory (MiB)",
  节点数: "Nodes",
  "CPU 总数": "Total CPUs",
  集群: "Cluster",
  每用户并发: "Jobs per user",
  账户级: "Account level",
  所有分区: "All partitions",
  未设置: "Unset",
  作业总数: "Total jobs",
  节点总数: "Total nodes",
  分区总数: "Total partitions",
  关联总数: "Total associations",
  运行中: "Running",
  排队中: "Pending",
  " 条": " records",
  取消作业: "Cancel job",
  调整限额: "Edit limit",
  暂无匹配记录: "No matching records",
  "服务端未提供此操作。": "This operation is unavailable on the server.",
  "调整 MaxJobs": "Edit MaxJobs",
  "作业 ": "Job ",
  "已核验 MaxJobs = ": "Verified MaxJobs = ",
  "请求已受理，但回读尚未确认新限额。":
    "Request accepted. The new limit has not yet been verified.",
  "取消请求已受理，列表已刷新。": "Cancellation accepted. List refreshed.",
  无效的路径参数: "Invalid path parameter",
  请填写请求体: "Enter a request body",
  "执行 ": "Send ",
  " 请求": " request",
};
function t(text) {
  return language === "en" ? (english[text] ?? text) : text;
}
function applyPreferences() {
  document.documentElement.lang = language;
  document.documentElement.dataset.theme = $("#theme").value;
  $("#language").value = language;
  document.title = "Slurm Panel · " + t("集群管理");
  for (const node of $$("[data-text]")) node.textContent = t(node.dataset.text);
  for (const attr of ["aria-label", "placeholder"])
    for (const node of $$("[data-" + attr + "]"))
      node.setAttribute(attr, t(node.getAttribute("data-" + attr)));
  $("#status").textContent = t(connection ? "已连接" : "未连接");
  $("#address").textContent = connection?.endpoint || t("尚未连接集群");
  $("#crumb").textContent = t(current ? pages[current][0] : "连接设置");
  if (current) {
    $("#title").textContent = $("#listName").textContent = t(pages[current][0]);
    if (columns[current]) drawMainTools();
    if (columns[current]) render();
    else pageControls();
    if (selected)
      $("#opName").textContent = $("#runOperation").textContent = t(
        describe(selected).title,
      );
  }
  if (!$("#detailPage").hidden) updateDetailTitle(readDetailRoute().id);
  $("#copy-command").textContent = t("复制命令");
  updateMode();
}
const savedTheme = preference("theme", "light");
$("#theme").value = ["light", "dark", "system"].includes(savedTheme)
  ? savedTheme
  : "light";
for (const key of ["theme", "language"]) {
  $("#" + key).onchange = (event) => {
    const value = event.target.value;
    try {
      localStorage.setItem("slurm-panel." + key, value);
    } catch {
      /* Session-only preferences. */
    }
    if (key === "language") {
      language = value;
      applyPreferences();
    } else document.documentElement.dataset.theme = value;
  };
}
function normalize(input) {
  const url = new URL(input);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error(t("请输入不含凭据、查询参数的 HTTP(S) 地址。"));
  return url.href.replace(/\/+$/, "");
}
const link = new URLSearchParams(location.search);
const requestedPage = Object.hasOwn(pages, link.get("page"))
  ? link.get("page")
  : null;
if (link.get("embed") === "1") document.body.classList.add("embedded");
$("#connectVersion").value = link.get("version") || "";
const addressKey = "slurm-panel.address";
const credentialKey = "slurm-panel.credential";
let autofilledFor = "";

function addEndpointChoice(endpoint) {
  const choices = $("#endpointChoices");
  if (endpoint && !Array.from(choices.options).some(option => option.value === endpoint))
    choices.append(new Option(endpoint, endpoint));
}

function savedCredential() {
  try {
    const saved = JSON.parse(localStorage.getItem(credentialKey));
    if (typeof saved?.token === "string" && typeof saved?.endpoint === "string")
      return saved;
  } catch {
    /* Invalid or inaccessible browser storage. */
  }
  return null;
}

function fillMatchingToken() {
  const input = $("#token");
  if (autofilledFor) input.value = "";
  autofilledFor = "";
  if (input.value || !$("#rememberToken").checked) return;
  const saved = savedCredential();
  if (!saved) return;
  try {
    if (normalize($("#endpoint").value.trim()) === saved.endpoint) {
      input.value = saved.token;
      autofilledFor = saved.endpoint;
    }
  } catch {
    /* An address may be incomplete while the user types. */
  }
}
$("#token").oninput = () => {
  autofilledFor = "";
};
$("#endpoint").oninput = fillMatchingToken;
for (const [selector, key] of [
  ["#rememberAddress", addressKey],
  ["#rememberToken", credentialKey],
]) {
  $(selector).onchange = (event) => {
    if (!event.target.checked) {
      try {
        localStorage.removeItem(key);
      } catch {
        message(t("浏览器未允许清除保存的数据。"));
      }
    }
  };
}
const sessionKey = "slurm-panel.active-session";
function clearSession() {
  try {
    sessionStorage.removeItem(sessionKey);
  } catch {
    /* Storage can be disabled. */
  }
}
function saveSession() {
  try {
    sessionStorage.setItem(
      sessionKey,
      JSON.stringify({
        endpoint: connection.endpoint,
        token: connection.token,
        version: connection.version,
        page: current,
        entry: location.pathname + location.search,
      }),
    );
    return true;
  } catch {
    return false;
  }
}
async function restoreSession() {
  if (performance.getEntriesByType("navigation")[0]?.type !== "reload") {
    clearSession();
    return;
  }
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem(sessionKey));
  } catch {
    clearSession();
    return;
  }
  if (!saved) return;
  try {
    if (
      saved.entry !== location.pathname + location.search ||
      !Object.hasOwn(pages, saved.page) ||
      typeof saved.token !== "string" ||
      !saved.token ||
      normalize(saved.endpoint) !== saved.endpoint
    ) {
      clearSession();
      return;
    }
  } catch {
    clearSession();
    return;
  }
  $("#startup").textContent = t("正在恢复连接…");
  $("#endpoint").value = saved.endpoint;
  $("#connectVersion").value = saved.version || "";
  autofilledFor = saved.endpoint;
  $("#token").value = saved.token;
  updateMode();
  await checkConnection(true, saved.page);
}
function rememberConnection(endpoint, token) {
  try {
    if ($("#rememberAddress").checked)
      localStorage.setItem(addressKey, endpoint);
    if ($("#rememberToken").checked)
      localStorage.setItem(credentialKey, JSON.stringify({ endpoint, token }));
    return "";
  } catch {
    return t("连接成功，但浏览器未允许保存所选连接信息。");
  }
}

async function call(path, method = "GET", body, target = connection) {
  if (!target || !/^\/(?:openapi\/v3$|(?:slurmdb|slurm|util)\/)/.test(path))
    throw Error(t("无效的 API 请求"));
  const response = await fetch(target.base + path, {
    method,
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    headers: {
      Accept: "application/json",
      ...(target.id ? { "X-Panel-Request": "1", "X-Panel-Connection": target.id } : {}),
      ...(target.token ? { "X-SLURM-USER-TOKEN": target.token } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    signal: AbortSignal.timeout(30000),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if ([401, 403].includes(response.status)) {
    const error = Error(
      t(response.status === 401 ? "服务端拒绝认证" : "权限不足") +
        " (HTTP " +
        response.status +
        ")",
    );
    error.status = response.status;
    throw error;
  }
  const raw = await response.text();
  let result;
  try {
    result = raw ? JSON.parse(raw) : {};
  } catch {
    throw Error(
      "HTTP " + response.status + t(" · 响应并非 JSON，请核对 API endpoint。"),
    );
  }
  if (!response.ok || result.errors?.length) {
    const error = Error(
      "HTTP " +
        response.status +
        " · " +
        (result.errors
          ?.map((e) => e.description || e.error || JSON.stringify(e))
          .join(" / ") ||
          result.error ||
          response.statusText),
    );
    error.result = result;
    throw error;
  }
  return result;
}
function disconnect() {
  seq++;
  connection = null;
  spec = null;
  operations = [];
  data = [];
  current = null;
  selected = null;
  updateResourceNav();
  $("#address").textContent = t("尚未连接集群");
  $("#connection").classList.add("active");
  $("#status").textContent = t("未连接");
  $("#status").className = "";
  $("#crumb").textContent = t("连接设置");
  if (!$("#detailPage").hidden) leaveDetailPage();
  $("#connect").hidden = false;
  $("#panel").hidden = true;
  delete $("#taskDialog").dataset.changed;
  $("#taskDialog").close();
  $("#resourceResult").replaceChildren();
  $("#token").value = "";

  $("#summaryTable tbody").replaceChildren();
  $$("nav button").forEach((b) => {
    b.disabled = true;
    b.hidden = false;
    b.classList.remove("active");
  });
  message("");
}
function compareVersion(a, b) {
  const parts = (s) => s.slice(1).split(".").map(Number);
  const x = parts(a),
    y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++)
    if (x[i] !== y[i]) return (y[i] || 0) - (x[i] || 0);
  return 0;
}
function catalog(doc) {
  return Object.entries(doc.paths || {})
    .flatMap(([path, item]) => {
      return Object.entries(item).flatMap(([key, op]) => {
        if (!["get", "post", "put", "patch", "delete"].includes(key)) return [];
        // Older plugin specs use relative paths and a versioned servers[].url.
        const servers = op.servers ?? item.servers ?? doc.servers ?? [];
        const serverPath = servers.length
          ? new URL(servers[0].url, "http://localhost").pathname
          : "";
        const pattern = /^\/(?:slurm|slurmdb|util)\/(v[\d.]+)\//;
        const route = pattern.test(path)
          ? path
          : serverPath.replace(/\/$/, "") + path;
        const version = route.match(pattern)?.[1];
        if (!version) return [];
        const params = new Map();
        for (const entry of [
          ...(item.parameters || []),
          ...(op.parameters || []),
        ]) {
          const p = resolve(entry, doc);
          params.set(p.in + "." + p.name, p);
        }
        return [
          {
            path: route,
            method: key.toUpperCase(),
            version,
            op,
            params: [...params.values()],
          },
        ];
      });
    })
    .sort(
      (a, b) =>
        compareVersion(a.version, b.version) || a.path.localeCompare(b.path),
    );
}
const copyCommand = $("#copy-command");
let copyFeedbackTimer;
const lifespanSelect = $("#token-lifespan");
function updateTokenCommand() {
  $("#token-command").textContent = "scontrol token lifespan=" + lifespanSelect.value;
  clearTimeout(copyFeedbackTimer);
  copyCommand.textContent = t("复制命令");
}
lifespanSelect.onchange = updateTokenCommand;
updateTokenCommand();
copyCommand.onclick = async () => {
  const command = $("#token-command");
  clearTimeout(copyFeedbackTimer);
  try {
    await navigator.clipboard.writeText(command.textContent);
    copyCommand.textContent = t("已复制");
  } catch {
    const range = document.createRange();
    range.selectNodeContents(command);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    copyCommand.textContent = t("请手动复制");
  }
  copyFeedbackTimer = setTimeout(() => {
    copyCommand.textContent = t("复制命令");
  }, 2400);
};

let checkId = 0,
  lastProbe;
function updateMode() {
  const version = $("#connectVersion").value.trim();
  $("#versionMode").textContent =
    version && version !== "auto" ? version : t("自动探测");
  const line = $("#probeStatus");
  line.hidden = !lastProbe;
  if (lastProbe)
    line.textContent =
      t("服务端已接受令牌") +
      " · " +
      lastProbe.versions.join(", ") +
      (lastProbe.exp
        ? " · " +
          t("过期时间") +
          " " +
          new Date(lastProbe.exp * 1000).toLocaleString(language)
        : "");
}
function resetProbe() {
  clearLoginError();
  message("");
  checkId++;
  lastProbe = null;
  $("#login button[type=submit]").disabled = $("#detect").disabled = false;
  $("#versions").replaceChildren(new Option("auto", "auto"));
  updateMode();
}
for (const selector of ["#endpoint", "#token", "#connectVersion"])
  $(selector).addEventListener("input", resetProbe);
function tokenExpiry(token) {
  try {
    const parts = token.split(".");
    if (
      parts.length !== 3 ||
      parts.some((p) => !p || !/^[A-Za-z0-9_-]+$/.test(p))
    )
      throw Error();
    const decode = (part) =>
      JSON.parse(
        new TextDecoder().decode(
          Uint8Array.from(
            atob(part.replace(/-/g, "+").replace(/_/g, "/")),
            (c) => c.charCodeAt(0),
          ),
        ),
      );
    const header = decode(parts[0]),
      claims = decode(parts[1]);
    if (
      typeof header?.alg !== "string" ||
      !header.alg ||
      header.alg.toLowerCase() === "none" ||
      !claims ||
      Array.isArray(claims) ||
      typeof claims !== "object"
    )
      throw Error();
    if (["exp", "nbf"].some((k) => k in claims && !Number.isFinite(claims[k])))
      throw Error();
    return { exp: claims.exp, nbf: claims.nbf };
  } catch {
    throw Error(t("令牌格式无效"));
  }
}
async function requiresToken(path, target) {
  try {
    await call(path, "GET", undefined, { ...target, token: "" });
    return false;
  } catch (e) {
    if (e.status === 401 || e.status === 403) return true;
    throw e;
  }
}
async function checkConnection(login, resumePage = null) {
  if (!$("#endpoint").reportValidity() || !$("#token").reportValidity()) return;
  if (!$("#connectVersion").checkValidity()) {
    $("#advancedConnection").open = true;
    $("#connectVersion").reportValidity();
    return;
  }
  const id = ++checkId,
    button = $("#login button[type=submit]");
  button.disabled = $("#detect").disabled = true;
  lastProbe = null;
  updateMode();
  clearLoginError();
  let errorField = $("#endpoint");
  message(t("探测中…"));
  try {
    const endpoint = normalize($("#endpoint").value.trim());
    errorField = $("#token");
    if (autofilledFor && endpoint !== autofilledFor)
      throw Error(t("地址已更改，请输入该集群的令牌。"));
    const token = $("#token")
      .value.trim()
      .replace(/^SLURM_JWT=/, "")
      .trim();
    const { exp, nbf } = tokenExpiry(token),
      now = Date.now() / 1000;
    if (exp !== undefined && exp <= now) throw Error(t("令牌已过期，请生成新令牌后粘贴到这里。"));
    if (nbf !== undefined && nbf > now) throw Error(t("令牌尚未生效"));
    errorField = $("#endpoint");
    const target = {
      endpoint,
      token,
      base: endpoint,
    };
    if (forwarding) {
      const response = await fetch("./connections", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Panel-Request": "1" },
        body: JSON.stringify({ endpoint }),
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      const result = await response.json();
      if (!response.ok || !result.id) throw Error(result.error || response.statusText);
      target.id = result.id;
      target.base = new URL("./api", location.href).href;
    }
    const doc = await call("/openapi/v3", "GET", undefined, target);
    if (id !== checkId) return;
    let ops = catalog(doc);
    const versions = [...new Set(ops.map((o) => o.version))];
    if (!versions.length) throw Error(t("未发现支持的 Slurm OpenAPI 接口。"));
    $("#versions").replaceChildren(
      ...["auto", ...versions].map((v) => new Option(v, v)),
    );
    const manual = $("#connectVersion").value.trim();
    if (manual && manual !== "auto") {
      const wanted = manual.startsWith("v") ? manual : "v" + manual;
      if (!versions.includes(wanted)) {
        errorField = $("#connectVersion");
        $("#advancedConnection").open = true;
        throw Error(
          wanted + " · " + t("可用版本") + ": " + versions.join(", "),
        );
      }
      ops = ops.filter((o) => o.version === wanted);
    }
    const knownRead =
      /^\/(slurm|slurmdb)\/v[0-9.]+\/(ping|diag|nodes|partitions|accounts|users|clusters|jobs|conf)\/?$/;
    const candidates = ops.filter(
      (o) =>
        o.method === "GET" &&
        knownRead.test(o.path) &&
        !o.params.some((p) => p.required),
    );
    const ordered = [
      ...new Set([
        ...candidates.filter((o) => o.path.endsWith("/ping/")),
        ...candidates,
      ]),
    ];
    let verified = await requiresToken("/openapi/v3", target);
    if (!ordered.length && !verified)
      throw Error(t("没有可用于校验的只读操作"));
    let accepted = !ordered.length && verified;
    const tried = new Set();
    for (const probe of ordered) {
      if (id !== checkId) return;
      if (tried.has(probe.path.replace(probe.version, ""))) continue;
      tried.add(probe.path.replace(probe.version, ""));
      try {
        await call(probe.path, "GET", undefined, target);
        accepted = true;
        if (verified || (await requiresToken(probe.path, target))) {
          verified = true;
          break;
        }
      } catch (e) {
        if (e.status !== 403) throw e;
      }
      if (id !== checkId) return;
    }
    if (id !== checkId) return;
    if (!accepted) throw Error(t("权限不足") + " (HTTP 403)");
    if (!verified) throw Error(t("接口允许匿名读取，无法确认令牌有效性"));
    lastProbe = { versions, exp };
    updateMode();
    message("");
    if (!login) return;
    const previousPage = connection?.endpoint === endpoint ? current : null;
    target.version = manual;
    if (connection?.endpoint !== endpoint) {
      foldedAccounts.clear();
      listViews.clear();
      $("#search").value = "";
    }
    connection = target;
    document.body.classList.remove("editing-connection");
    addEndpointChoice(endpoint);
    spec = doc;
    operations = ops;
    const storageMessage = resumePage
      ? ""
      : rememberConnection(endpoint, token);
    autofilledFor = "";
    $("#token").value = "";
    $("#connect").hidden = true;
    $("#status").textContent = t("已连接");
    $("#connection").classList.remove("active");
    $("#status").className = "online";
    $("#address").textContent = endpoint;
    for (const b of $$("nav button")) {
      const enabled = Boolean(availablePage(b.dataset.page));
      b.disabled = !enabled;
      b.hidden = !enabled;
    }
    delete document.body.dataset.starting;
    const loadingPage = navigate(
      availablePage(resumePage) || availablePage(previousPage) ||
        availablePage(requestedPage) ||
        Object.keys(pages).map(availablePage).find(Boolean),
    );
    restoreDetailPage();
    await loadingPage;
    if (!saveSession())
      message(t("浏览器阻止了标签页存储，刷新后需要重新连接。"));
    else if (storageMessage) message(storageMessage);
  } catch (e) {
    if (resumePage && id === checkId) {
      clearSession();
      $("#token").value = "";
      autofilledFor = "";
    }

    if (id === checkId) {
      delete document.body.dataset.starting;
      message("");
      showLoginError(e.status === 401 ? $("#token") : errorField,
        e instanceof TypeError || e.name === "TimeoutError"
          ? t("无法连接集群，请检查地址、网络或跨域设置")
          : e.message,
      );
    }
  } finally {
    if (id === checkId) button.disabled = $("#detect").disabled = false;
  }
}
$("#detect").onclick = () => checkConnection(false);
$("#login").onsubmit = (e) => {
  e.preventDefault();
  checkConnection(true);
};
$("#connectVersion").addEventListener(
  "invalid",
  () => ($("#advancedConnection").open = true),
);
function closeConnectionSettings() {
  if (!document.body.classList.contains("editing-connection")) return;
  document.body.classList.remove("editing-connection");
  $("#connect").hidden = true;
  $("#connection").classList.remove("active");
  $("#token").value = "";
  autofilledFor = "";
  resetProbe();
}
$("#connection").onclick = () => {
  if (!connection || document.body.classList.contains("editing-connection")) return;
  document.body.classList.add("editing-connection");
  $("#connection").classList.add("active");
  $("#endpoint").value = connection.endpoint;
  $("#token").value = connection.token;
  autofilledFor = connection.endpoint;
  $("#connectVersion").value = connection.version || "";
  $("#connect").hidden = false;
  resetProbe();
  $("#endpoint").focus();
};
$("#returnWorkspace").onclick = closeConnectionSettings;
$("#disconnectCluster").onclick = () => {
  closeConnectionSettings();
  clearSession();
  disconnect();
  fillMatchingToken();
};
const findOp = (method, suffix, group) =>
  operations.find(
    (o) =>
      o.method === method &&
      o.path === "/" + group + "/" + o.version + "/" + suffix,
  );
function availablePage(page) {
  if (!page) return null;
  return (
    (page === "accounts" ? ["accounts", "users", "associations"] : [page]).find(
      (id) => pageOperations(id).length,
    ) || null
  );
}
function limitSchema(op) {
  if (!op) return {};
  const path = ["associations", "*", "max", "jobs", "active"];
  let schema = resolve(op.op.requestBody).content?.["application/json"]?.schema;
  for (const key of path) {
    const obj = resolve(schema);
    schema = key === "*" ? obj.items : obj.properties?.[key];
  }
  return resolve(schema);
}
const isAccounting = (page) =>
  ["accounts", "users", "associations"].includes(page);
const compactNav = matchMedia("(max-width: 720px)");
function updateResourceNav() {
  const nav = $("#resourceNav");
  const compact = compactNav.matches && typeof nav.showPopover === "function";
  nav.toggleAttribute("popover", compact);
  $("#resourceMenu").hidden = !compact || !connection || !nav.querySelector("button:not([hidden])");
  $("#resourceMenu").classList.toggle("active", Boolean(nav.querySelector("button.active")));
}
function revealCurrentNav() {
  if (compactNav.matches) return;
  const nav = $("aside nav"), item = nav.querySelector('[aria-current="page"]');
  if (!item) return;
  const area = nav.getBoundingClientRect(), rect = item.getBoundingClientRect();
  if (rect.top < area.top + 3) nav.scrollTop += rect.top - area.top - 3;
  else if (rect.bottom > area.bottom - 3) nav.scrollTop += rect.bottom - area.bottom + 3;
}
compactNav.addEventListener("change", () => {
  updateResourceNav();
  revealCurrentNav();
});
async function navigate(page) {
  closeConnectionSettings();
  if (!$("#detailPage").hidden) {
    history.replaceState(null, "", location.pathname + location.search);
    leaveDetailPage();
  }
  if (current && columns[current]) mainView().search=$("#search").value;
  const request = ++seq;
  const pageChanged = current !== page;
  current = page;
  $("#search").value=columns[page]?mainView().search:"";
  $("#queueTools").hidden = !columns[page];
  $("#detailLookup").replaceChildren();
  $("#detailLookup").hidden = true;
  if (connection) saveSession();
  message("");
  $("#panel").hidden = false;
  $("#taskDialog").close();
  selected = null;
  $("#resourceResult").replaceChildren();
  $("#crumb").textContent = t(pages[page][0]);
  $$("nav button").forEach((b) =>
    b.classList.toggle(
      "active",
      b.dataset.page === (isAccounting(page) ? "accounts" : page),
    ),
  );
  if ($("#resourceNav").hasAttribute("popover")) $("#resourceNav").hidePopover();
  for (const b of $$("nav button")) {
    if (b.classList.contains("active")) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  updateResourceNav();
  if (pageChanged) revealCurrentNav();
  if (page !== "associations") associationFilter = "";
  const [name, , group, key] = pages[page];
  $("#title").textContent = t(name);

  $("#listName").textContent = t(name);
  data = [];
  accountGroups = null;
  $("#summaryTable").hidden = $("#metrics").hidden = !columns[page];
  if (!columns[page]) {
    pageControls();
    const primary = pageOperations(page).find(
      (op) =>
        op.method === "GET" &&
        !describe(op).confirm &&
        !op.path.includes("{") &&
        !op.params.some((p) => p.required),
    );
    $("#refresh").hidden = !primary;
    if (primary) {
      message(t("正在读取…"));
      try {
        const result = await call(primary.path);
        if (request === seq) {
          showResult($("#resourceResult"), result);
          message("");
        }
      } catch (e) {
        if (request === seq) message(e.message, "error");
      }
    }
    return;
  }
  $("#refresh").hidden = false;
  drawMainTools();
  render();
  message(t("正在读取…"));
  try {
    const op = findOp("GET", key + "/", group);
    if (!op) throw Error(t("此 endpoint 未提供该接口。"));
    const result = await call(op.path);
    if (request !== seq) return;
    if (!Array.isArray(result[key]))
      throw Error(t("返回数据格式不符合接口定义。"));
    data = result[key];
    drawMainTools();
    if (page === "accounts") {
      accountGroups = null;
      const associations = findOp("GET", "associations/", "slurmdb");
      if (associations) {
        render();
        try {
          const links = await call(associations.path);
          if (request !== seq) return;
          if (Array.isArray(links.associations)) accountGroups = buildAccountGroups(data, links.associations);
        } catch (error) {
          if (request !== seq) return;
          render();
          message(t("关联不可用") + " · " + error.message, "error");
          return;
        }
      }
    }
    render();
    message((result.warnings || []).map((w) => w.description).join(" / "));
  } catch (e) {
    if (request === seq) message(e.message, "error");
  }
}
$$("nav button").forEach(
  (b) =>
    (b.onclick = () => {
      navigate(b.dataset.page);
    }),
);
$("#refresh").onclick = () => navigate(current);
$("#search").oninput = () => render();
const jobColumns = [
  ["job_id", "作业 ID"], ["name", "名称"], ["user_name", "用户"], ["account", "账户"],
  ["partition", "分区"], ["job_state", "状态"], ["priority", "优先级"], ["state_reason", "等待原因"],
  ["submit_time", "提交时间"], ["start_time", "开始时间"], ["time_limit", "时限（分钟）"],
  ["cpus", "CPU 核数"], ["node_count", "节点数"], ["nodes", "分配节点"], ["qos", "QoS"],
];
const listViews = new Map();
function listView(id, defaults) {
  if (!listViews.has(id)) listViews.set(id, {
    filters: new Map(), visible: new Set(defaults), sort: "", direction: 1, search: "",
  });
  return listViews.get(id);
}
function jobValue(row, key) {
  let value = row[key];
  if (Array.isArray(value)) value = value.join(", ");
  else if (value && typeof value === "object")
    value = value.infinite ? Infinity : value.set ? value.number : null;
  if (key === "state_reason" && value === "None") return null;
  if ((key === "start_time" || key === "submit_time") && !value) return null;
  return value === "" ? null : value;
}
function jobText(row, key) {
  const value = jobValue(row, key);
  if (value == null) return "—";
  if (value === Infinity) return "∞";
  if (key === "start_time" || key === "submit_time")
    return new Date(value * 1000).toLocaleString(language);
  return value;
}
function filterValues(value) {
  return (Array.isArray(value) ? value : String(value ?? "").split(","))
    .map(v => String(v).trim()).filter(v => v && v !== "—");
}
function matchesFilters(view, row, valueOf) {
  return [...view.filters].every(([k,v]) => filterValues(valueOf(row,k)).includes(v));
}
function sortList(rows, view, valueOf) {
  if (!view.sort) return rows;
  const collator = new Intl.Collator(language, {numeric:true});
  return rows.sort((a,b) => {
    const x = valueOf(a,view.sort), y = valueOf(b,view.sort);
    const missing = v => v == null || v === "" || v === "—";
    if (missing(x) || missing(y)) return Number(missing(x)) - Number(missing(y));
    return view.direction * (typeof x === "number" && typeof y === "number"
      ? Number(x > y) - Number(x < y) : collator.compare(x,y));
  });
}
// Measure the browser's intrinsic column widths, including labels, badges and row actions.
const columnLayouts = new WeakMap();
function fitColumns(table, fields, view, choices) {
  const wrap = table.parentElement;
  const layout = () => {
    if (!wrap.clientWidth) return;
    const keys = fields.map(([key]) => key);
    const headers = Array.from(table.tHead.rows[0].cells);
    const rows = Array.from(table.tBodies[0].rows);
    const regular = rows.filter(row => row.cells.length === headers.length);
    const spanning = rows.filter(row => row.cells.length === 1);
    for (const cell of headers) cell.hidden = false;
    for (const row of regular) for (const cell of row.cells) cell.hidden = false;
    for (const row of spanning) row.cells[0].colSpan = headers.length;
    const chosen = new Set([keys[0]]);
    if (view.selectedColumns) {
      for (const key of keys) if (view.selectedColumns.has(key)) chosen.add(key);
    } else {
      table.style.width = "1px";
      const widths = headers.map(cell => cell.getBoundingClientRect().width);
      table.style.removeProperty("width");
      let remaining = wrap.clientWidth - widths[keys.length] - widths[0];
      for (const key of [...view.visible, ...keys]) {
        const i = keys.indexOf(key);
        if (i < 0 || chosen.has(key) || widths[i] > remaining) continue;
        chosen.add(key);
        remaining -= widths[i];
      }
    }
    keys.forEach((key,i) => {
      if (chosen.has(key)) return;
      headers[i].hidden = true;
      for (const row of regular) row.cells[i].hidden = true;
    });
    for (const row of spanning) row.cells[0].colSpan = chosen.size + 1;
    for (const box of choices.querySelectorAll("[data-column]")) box.checked = chosen.has(box.dataset.column);
  };
  columnLayouts.set(table, layout);
  layout();
}
let columnLayoutFrame;
function scheduleColumnLayout() {
  cancelAnimationFrame(columnLayoutFrame);
  columnLayoutFrame = requestAnimationFrame(() => {
    for (const table of document.querySelectorAll("table")) columnLayouts.get(table)?.();
  });
}
window.addEventListener("resize", scheduleColumnLayout);
document.addEventListener("toggle", scheduleColumnLayout, true);
function listHeader(head, fields, view, refresh) {
  head.replaceChildren();
  for (const [key,title] of fields) {
    const th = el("th"), button = actionButton(title, () => {
      view.direction = view.sort === key ? -view.direction :
        ["priority","job_id","submit_time","start_time"].includes(key) ? -1 : 1;
      view.sort = key;
      const table=head.closest("table");
      refresh();
      table?.querySelector('[data-sort="'+key+'"]')?.focus({preventScroll:true});
    });
    button.dataset.sort = key;
    if (view.sort === key) th.setAttribute("aria-sort",view.direction === 1 ? "ascending":"descending");
    th.append(button); head.append(th);
  }
  head.append(el("th",t("操作")));
}
function listTools(filters, choices, fields, keys, rows, view, valueOf, refresh, resetSearch) {
  filters.replaceChildren();
  choices.setAttribute("aria-label", t("显示列"));
  choices.replaceChildren(el("span", t("显示列"), "column-caption"));
  const selects = [];
  for (const key of keys) {
    const label = el("label", t(fields.find(([k])=>k===key)[1]));
    const select = el("select");
    select.dataset.filter=key;
    select.add(new Option(t("全部"),""));
    const values = new Set(rows.flatMap(row=>filterValues(valueOf(row,key))));
    if (view.filters.has(key)) values.add(view.filters.get(key));
    for (const value of [...values].sort()) select.add(new Option(value,value));
    select.value=view.filters.get(key)||"";
    select.onchange=()=>{
      if (select.value) view.filters.set(key,select.value); else view.filters.delete(key);
      refresh();
    };
    selects.push(select); label.append(select); filters.append(label);
  }
  filters.append(actionButton("重置筛选",()=>{
    view.filters.clear(); selects.forEach(s=>s.value=""); resetSearch(); refresh();
  }));
  fields.forEach(([key,title],i)=>{
    const label=el("label"),box=el("input");
    box.type="checkbox"; box.checked=view.visible.has(key); box.disabled=i===0;
    box.dataset.column = key;
    box.onchange=()=>{
      view.selectedColumns = new Set(
        Array.from(choices.querySelectorAll("[data-column]:checked"), input => input.dataset.column),
      );
      if (!box.checked && view.sort === key) view.sort="";
      refresh();
    };
    label.append(box,document.createTextNode(t(title))); choices.append(label);
  });
}
const mainKeys = {
  accounts:["name","organization","description"], users:["name","account","administrator_level"],
  nodes:["name","state","cpus","alloc_cpus","real_memory","partitions"],
  partitions:["name","state","nodes","node_count","cpus"],
  associations:["cluster","account","user","partition"],
};
const mainFilters = {
  accounts:["organization"], users:["account","administrator_level"], nodes:["state","partitions"],
  partitions:["state"], associations:["cluster","account","user","partition"],
  jobs:["job_state","user_name","account","partition"],
};
const extraFields = {
  nodes: [["features","可用特性"],["weight","节点权重"],["reason","状态原因"]],
  partitions: [["qos","QoS"]],
  associations: [["id","ID"],["priority","优先级"],["qos","QoS"]],
};
function mainFields() {
  if (current === "jobs") return jobColumns;
  return [...mainKeys[current].map((k,i)=>[k,columns[current][i]]), ...(extraFields[current] || [])];
}
function mainView() {
  return listView(current,current==="jobs"?jobColumns.slice(0,9).map(f=>f[0]):mainKeys[current]);
}
function mainValue(row,key) {
  const i = mainKeys[current]?.indexOf(key) ?? -1;
  return i < 0 ? jobValue(row,key) : cells(row)[i];
}
function drawMainTools() {
  listTools($("#queueFilters"),$("#queueColumns"),mainFields(),mainFilters[current],data,
    mainView(),mainValue,render,()=>{$("#search").value="";associationFilter="";});
}
const columns = {
  accounts: ["账户", "组织", "说明", "操作"],
  users: ["用户", "默认账户", "权限", "操作"],
  jobs: ["作业 ID", "名称", "用户", "账户", "分区", "状态", "优先级", "等待原因", "操作"],
  nodes: [
    "节点",
    "状态",
    "CPU 核数",
    "已分配 CPU",
    "内存 (MiB)",
    "分区",
    "操作",
  ],
  partitions: ["分区", "状态", "节点", "节点数", "CPU 总数", "操作"],
  associations: ["集群", "账户", "用户", "分区", "操作"],
};

function cells(r) {
  if (current === "accounts") return [r.name, r.organization, r.description];
  if (current === "users")
    return [r.name, r.default?.account, state(r.administrator_level)];

  if (current === "jobs") return jobColumns
    .map(([key]) => jobText(r, key));
  if (current === "nodes")
    return [
      r.name,
      state(r.state),
      r.cpus,
      r.alloc_cpus,
      r.real_memory,
      state(r.partitions),
    ];
  if (current === "partitions")
    return [
      r.name,
      state(r.partition?.state ?? r.state),
      r.nodes?.configured ?? (typeof r.nodes === "string" ? r.nodes : null),
      r.nodes?.total ?? r.total_nodes,
      r.cpus?.total ?? r.total_cpus,
    ];
  return [
    r.cluster,
    r.account,
    r.user || t("账户级"),
    r.partition || t("所有分区"),
  ];
}
let associationFilter = "";
function actionButton(title, fn) {
  const b = el("button", t(title));
  b.type = "button";
  b.onclick = fn;
  return b;
}
function operationLink(title, method, group, path, params = {}, body) {
  const op = findOp(method, path, group);
  if (!op) return null;
  return actionButton(title, async () => {
    choose(op);
    for (const input of $$("#params [data-key]"))
      if (Object.hasOwn(params, input.dataset.key))
        input.value = params[input.dataset.key];
    if (body !== undefined) setBody(op, body);
  });
}
function addLink(parent, ...args) {
  const b = operationLink(...args);
  if (b) parent.append(b);
}
const jobDetail = { resource: "job", parameter: "job_id", title: "作业详情", field: "作业 ID" };
const nodeDetail = { resource: "node", parameter: "node_name", title: "节点详情", field: "节点" };
const clusterDetail = { resource: "cluster", parameter: "cluster_name", title: "集群详情", field: "集群" };
function detailConfig() {
  if (current === "clusters") return clusterDetail;
  return current === "nodes" ? nodeDetail : jobDetail;
}
function isPageDetail(op) {
  if (!["jobs", "history", "nodes", "clusters"].includes(current) || op.method !== "GET") return false;
  const { resource, parameter } = detailConfig();
  return op.path.replace(/\/$/, "").endsWith("/" + resource + "/{" + parameter + "}");
}
function readDetailRoute() {
  return history.state?.recordDetail || history.state?.jobDetail;
}
function updateDetailTitle(id) {
  const title = t(detailConfig().title);
  $("#crumb").textContent = title;
  $("#detailPageTitle").textContent = title + (detailConfig() === jobDetail ? " #" : " · ") + id;
}
async function loadPageDetail(container, op, id, query = "") {
  const view = el("div", t("正在读取…"), "record-view page-detail");
  view.setAttribute("aria-live", "polite");
  container.replaceChildren(view);
  try {
    if (!id || [".", ".."].includes(id) || id.includes("/")) throw Error(t("无效的路径参数"));
    const result = await call(op.path.replace("{" + detailConfig().parameter + "}", encodeURIComponent(id)) + query);
    if (!view.isConnected) return;
    showResult(view, result, true);
  } catch (error) {
    feedback(view, error.message, "error");
  }
}

let returnFocus;
let listScroll = [];
function openDetailPage(op, id, query = "", push = true) {
  if ($("#taskDialog").open) $("#taskDialog").close();
  if ($("#detailPage").hidden) {
    returnFocus = document.activeElement;
    listScroll = [document.querySelector("main"), ...$$("#panel .overflow")].map(node =>
      [node, node.scrollTop, node.scrollLeft]);
  }
  if (push) {
    const route = { page: current, endpoint: connection.endpoint, id, query };
    history.pushState({ recordDetail: route }, "", "#" + detailConfig().resource + "=" + encodeURIComponent(id));
  }
  $("#panel").hidden = true;
  $("#detailPage").hidden = false;
  updateDetailTitle(id);
  $("main").scrollTop = 0;
  $("#detailPageTitle").focus({ preventScroll: true });
  loadPageDetail($("#detailPageContent"), op, id, query);
}
function leaveDetailPage() {
  $("#detailPage").hidden = true;
  $("#detailPageContent").replaceChildren();
  $("#panel").hidden = !connection;
  scheduleColumnLayout();
  if (current) $("#crumb").textContent = t(pages[current][0]);
  for (const [node, top, left] of listScroll) node.scrollTo(left, top);
  listScroll = [];
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  returnFocus = null;
}
function restoreDetailPage() {
  const route = readDetailRoute();
  if (connection && route?.endpoint === connection.endpoint && route.page === current) {
    const op = pageOperations(current).find(isPageDetail);
    if (op) return openDetailPage(op, route.id, route.query, false);
  }
  if (!$("#detailPage").hidden) leaveDetailPage();
}
window.addEventListener("popstate", restoreDetailPage);
$("#backToList").onclick = () => history.back();
function recordDetailButton(op, id) {
  return actionButton(detailConfig().title, () => openDetailPage(op, String(id)));
}

function openDetailLookup(op) {
  const area = $("#detailLookup");
  area.hidden = false;
  const form = el("form");
  area.replaceChildren(form);
  const label = el("label", t(detailConfig().field)), input = el("input");
  input.required = true;
  input.dataset.key = detailConfig().parameter;
  label.append(input);
  form.append(label);
  enhanceInput(input);
  const more = el("details");
  more.append(el("summary", t("更多筛选条件")));
  for (const p of op.params.map(p => resolve(p)).filter(p => p.in === "query")) {
    const field = el("label", fieldLabel(p.name));
    const control = el(p.schema?.enum ? "select" : "input");
    if (p.schema?.enum) {
      for (const value of ["", ...p.schema.enum]) control.add(new Option(value, value));
    }
    control.name = p.name;
    control.required = Boolean(p.required);
    field.append(control);
    more.append(field);
  }
  if (more.childElementCount > 1) form.append(more);
  const run = el("button", t("查看"), "primary");
  const close = actionButton("关闭", () => {
    area.hidden = true;
    area.replaceChildren();
    $("#resourceActions [data-detail-lookup]")?.focus();
  });
  const actions = el("div", null, "lookup-actions");
  actions.append(run, close);
  form.append(actions);
  form.onsubmit = event => {
    event.preventDefault();
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(form)) if (value) query.append(key, value);
    openDetailPage(op, input.value.trim(), query.size ? "?" + query : "");
  };
  input.focus();
}
function pageControls() {
  const tabs = $("#accountTabs"),
    actions = $("#resourceActions");
  tabs.hidden = !isAccounting(current);
  tabs.replaceChildren();
  actions.replaceChildren();
  if (isAccounting(current)) {
    for (const page of ["accounts", "users", "associations"]) {
      if (!pageOperations(page).length) continue;
      const b = actionButton(pages[page][0], () => {
        $("#search").value = "";
        associationFilter = "";
        navigate(page);
      });
      b.classList.toggle("active", page === current);
      tabs.append(b);
    }
  }
  for (const op of pageOperations(current)) {
    if (isPageDetail(op)) {
      const lookup = actionButton(describe(op).title, () => openDetailLookup(op));
      lookup.dataset.detailLookup = "";
      actions.append(lookup);
      continue;
    }
    const b = actionButton(describe(op).title, () => {
      choose(op);
      const suffix = op.path.split("/").slice(3).join("/");
      if (op.method === "POST") {
        const seeds = {
          "accounts/": {
            accounts: [{ name: "", description: "", organization: "" }],
          },
          "users/": { users: [{ name: "" }] },
          "associations/": {
            associations: [
              { account: associationFilter, user: "", cluster: "" },
            ],
          },
          "job/submit": { script: "#!/bin/bash\n", job: { name: "" } },
        };
        if (seeds[suffix] && op.op.requestBody) setBody(op, seeds[suffix]);
      }
    });
    if ($("#resourceNav").querySelector('[data-page="' + current + '"]')) {
      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const use = document.createElementNS(icon.namespaceURI, "use");
      use.setAttribute("href", "#i-" + (op.method === "DELETE" ? "remove" :
        describe(op).confirm ? "edit" : "search"));
      icon.setAttribute("class", "icon");
      icon.setAttribute("aria-hidden", "true");
      icon.append(use);
      b.prepend(icon);
      b.classList.add("resource-action");
    }
    actions.append(b);
  }
}
function rowActions(row, td) {
  if (current === "accounts" || current === "users") {
    const account = current === "accounts";
    const group = account ? "account" : "user";
    const key = account
      ? "account_name"
      : findOp("GET", "user/{user_name}", "slurmdb")
        ? "user_name"
        : "name";
    const path = group + "/{" + key + "}";
    const params = { [key]: row.name };
    addLink(td, "记录详情", "GET", "slurmdb", path, params);
    const item = account
      ? {
          name: row.name,
          organization: row.organization,
          description: row.description,
        }
      : { name: row.name };
    addLink(
      td,
      "编辑",
      "POST",
      "slurmdb",
      current + "/",
      {},
      { [current]: [item] },
    );
    if (account && availablePage("associations"))
      td.append(
        actionButton("成员关联", () => {
          associationFilter = row.name;
          $("#search").value = "";
          navigate("associations");
        }),
      );
    addLink(td, "删除", "DELETE", "slurmdb", path, params);
  } else if (current === "associations") {
    const identity = {
      account: row.account,
      cluster: row.cluster,
      user: row.user,
      partition: row.partition,
      ...(row.id == null ? {} : { id: row.id }),
    };
    addLink(
      td,
      "编辑",
      "POST",
      "slurmdb",
      "associations/",
      {},
      { associations: [identity] },
    );
    const limit = limitSchema(findOp("POST", "associations/", "slurmdb"));
    if (limit.properties?.number || limit.type === "integer")
      td.append(actionButton("调整限额", () => quickAction(row)));
  } else if (current === "jobs") {
    const detail = findOp("GET", "job/{job_id}", "slurm");
    if (detail) td.append(recordDetailButton(detail, row.job_id));
    const edit = findOp("POST", "job/{job_id}", "slurm");
    if (edit) td.append(actionButton("编辑", () => choose(edit, row)));
    if (findOp("DELETE", "job/{job_id}", "slurm"))
      td.append(actionButton("取消作业", () => quickAction(row)));
  } else {
    const node = current === "nodes";
    const key = node ? "node_name" : "partition_name";
    const path = (node ? "node" : "partition") + "/{" + key + "}";
    if (node) {
      const detail = findOp("GET", path, "slurm");
      if (detail) td.append(recordDetailButton(detail, row.name));
      nodeMaintenanceActions(row, td, path);
    } else addLink(td, "记录详情", "GET", "slurm", path, { [key]: row.name });
    if (node) {
      const edit = findOp("POST", path, "slurm");
      if (edit) td.append(actionButton("编辑", () => choose(edit, row)));
    } else addLink(td, "编辑", "POST", "slurm", path, { [key]: row.name });
  }
}
function nodeMaintenanceActions(row, td, path) {
  const op = findOp("POST", path, "slurm");
  if (!op || !row.name) return;
  const body = resolve(op.op.requestBody);
  const fields = resolve(body.content?.["application/json"]?.schema).properties;
  const field = resolve(fields?.state);
  const array = field.type === "array";
  const choices = (array ? resolve(field.items) : field).enum;
  const unavailable = state(row.state).split(/[^A-Z_]+/).some(
    (flag) => ["DOWN", "DRAIN", "DRAINED", "DRAINING", "FAIL", "FAILING"].includes(flag),
  );
  const command = unavailable ? "RESUME" : "DRAIN";
  const drain = command === "DRAIN";
  if (!choices?.includes(command) || (drain && !fields.reason)) return;
  const title = drain ? "维护下线" : "恢复上线";
  td.append(actionButton(title, () => {
    const target = connection;
    const detail = [
      target.endpoint, row.name + " · " + t("当前状态") + " " + state(row.state),
      row.reason,
      t(drain ? "停止分配新作业，已在运行的作业可继续完成。" : "请求恢复调度。节点能否接收作业取决于控制器和节点健康状态。"),
    ].filter(Boolean).join("\n");
    confirmAction(t(title), detail, undefined, async () => {
      const update = { state: array ? [command] : command };
      if (drain) update.reason = $("#drainReason").value.trim();
      try {
        await call(op.path.replace("{node_name}", encodeURIComponent(row.name)), op.method, update, target);
        if (current === "nodes" && connection === target) {
          await navigate("nodes");
          if (!$("#message").textContent) message(t("状态更新请求已受理。"));
        }
      } catch (error) {
        message(error.message, "error");
      }
    }, drain);
  }));
}
let accountGroups = null;
const foldedAccounts = new Set();
function buildAccountGroups(accounts, links) {
  const records = new Map(accounts.map(row => [row.name, row]));
  const linked = new Set(), groups = new Map();
  function entry(cluster, name) {
    if (!groups.has(cluster)) groups.set(cluster, new Map());
    const group = groups.get(cluster);
    if (!group.has(name)) group.set(name, { name, record: records.get(name), members: [], children: [] });
    return group.get(name);
  }
  for (const link of links) {
    if (!link.account) continue;
    const item = entry(link.cluster || "", link.account);
    linked.add(link.account);
    if (link.user) item.members.push(link);
    else if (link.parent_account) item.parent = link.parent_account;
  }
  for (const row of accounts) if (!linked.has(row.name)) entry("", row.name);
  return [...groups].map(([cluster, group]) => {
    const roots = [];
    for (const item of group.values()) {
      let ancestor = group.get(item.parent);
      const seen = new Set([item.name]);
      while (ancestor && !seen.has(ancestor.name)) {
        seen.add(ancestor.name);
        ancestor = group.get(ancestor.parent);
      }
      if (!ancestor && group.has(item.parent)) group.get(item.parent).children.push(item);
      else roots.push(item);
    }
    return { cluster, roots };
  });
}
function renderAccountTree(body, query) {
  const matches = text => String(text || "").toLowerCase().includes(query);
  const view=mainView(), org=view.filters.get("organization");
  function append(name, depth, key, expandable, columns, actions) {
    const row = el("tr"), cell = el("td");
    cell.style.paddingInlineStart = (12 + depth * 16) + "px";
    if (expandable) {
      const open = Boolean(query) || !foldedAccounts.has(key);
      const toggle = actionButton(name, () => {
        if (open) foldedAccounts.add(key); else foldedAccounts.delete(key);
        render();
      });
      toggle.disabled = Boolean(query);
      toggle.className = "tree-toggle";
      toggle.setAttribute("aria-expanded", String(open));
      cell.append(toggle);
    } else cell.textContent = name;
    row.append(cell);
    columns.forEach(value => row.append(el("td",value || "—")));
    const actionsCell = el("td");
    if (actions) actions(actionsCell);
    row.append(actionsCell);
    body.append(row);
    return !expandable || query || !foldedAccounts.has(key);
  }
  function matchItem(item) {
    return [item.name, item.record?.organization, item.record?.description].some(matches)
      || item.members.some(m => matches(m.user) || matches(m.partition));
  }
  function visible(item, all) { return ((!org || item.record?.organization===org) && (all || matchItem(item))) || item.children.some(child=>visible(child,all)); }
  const siblings = items => sortList([...items],view,(item,k)=>k==="name"?item.name:item.record?.[k]);
  function branch(item, cluster, depth, all) {
    if (!visible(item,all)) return;
    const expanded = append(item.name, depth, JSON.stringify([cluster, item.name]),
      item.children.length || item.members.length,
      [item.record?.organization, item.record?.description],
      item.record && (td => rowActions(item.record, td)));
    if (!expanded) return;
    const subtree = all || matches(item.name);
    for (const child of siblings(item.children)) branch(child, cluster, depth + 1, subtree);
    for (const m of item.members) if ((!org || org===item.record?.organization) && (subtree || matches(m.user) || matches(m.partition)))
      append(m.user, depth + 1, "", false, [t("成员"), m.partition], null);
  }
  for (const {cluster, roots} of accountGroups) {
    const all = !query || matches(cluster);
    if (!roots.some(item=>visible(item,all))) continue;
    if (append(cluster || t("无集群关联"), 0, JSON.stringify([cluster]), true, ["", ""], null)) {
      for (const item of siblings(roots)) branch(item, cluster, 1, all);
    }
  }
}
function render() {
  pageControls();
  const query = $("#search").value.toLowerCase().trim();
  const view=mainView(), fields=mainFields();
  const rows = data.filter(r => (!associationFilter || r.account === associationFilter) &&
    matchesFilters(view,r,mainValue) && cells(r).join(" ").toLowerCase().includes(query));
  sortList(rows,view,mainValue);
  const header=el("tr");
  listHeader(header,fields,view,render);
  $("#summaryTable thead").replaceChildren(header);
  const stats = [
    [
      {
        accounts: t("账户总数"),
        users: t("用户总数"),
        jobs: t("作业总数"),
        nodes: t("节点总数"),
        partitions: t("分区总数"),
        associations: t("关联总数"),
      }[current],
      data.length,
    ],
  ];
  if (current === "jobs")
    for (const [key, title] of [
      ["RUNNING", t("运行中")],
      ["PENDING", t("排队中")],
    ])
      stats.push([
        title,
        data.filter((r) => state(r.job_state).includes(key)).length,
      ]);
  if (current === "associations")
    stats.push(
      [t("账户"), new Set(data.map((r) => r.account)).size],
      [t("用户"), new Set(data.map((r) => r.user).filter(Boolean)).size],
    );
  $("#metrics").replaceChildren(
    ...stats.map(([label, n]) => {
      const box = el("div", null, "metric");
      box.append(el("span", label));
      box.append(el("strong", n));
      return box;
    }),
  );
  $("#count").textContent = rows.length + t(" 条");
  const body = $("#summaryTable tbody");
  body.replaceChildren();
  if (current === "accounts" && accountGroups) {
    renderAccountTree(body, query);
    $("#count").textContent = body.rows.length + t(" 条");
  } else for (const row of rows) {
    const tr = el("tr");
    const baseCells = cells(row);
    fields.forEach(([key], i) => {
      const value = i < baseCells.length ? baseCells[i] : jobText(row,key);
      const td = el("td");
      if (
        (current === "jobs" && i === 5) ||
        (["nodes", "partitions"].includes(current) && i === 1)
      ) {
        const badge = el("span", value, "state");
        badge.dataset.state = String(value).split(",")[0];
        td.append(badge);
      } else td.textContent = value ?? "—";
      tr.append(td);
    });
    const actions = el("td");
    rowActions(row, actions);
    tr.append(actions);
    body.append(tr);
  }
  if (!body.rows.length) {
    const tr = el("tr"),
      td = el("td", t("暂无匹配记录"));
    td.colSpan = header.cells.length;
    tr.append(td);
    body.append(tr);
  }
  fitColumns(body.closest("table"), fields, view, $("#queueColumns"));
}
let submitAction;
function confirmAction(title, detail, limit, execute, drain = false) {
  const reason = $("#drainReason");
  $("#drainLabel").hidden = reason.hidden = !drain;
  reason.required = drain;
  reason.value = "";
  reason.setCustomValidity("");
  $("#actionTitle").textContent = title;
  $("#detail").textContent = detail;
  $("#limitLabel").hidden = $("#limit").hidden = limit === undefined;
  $("#limit").required = limit !== undefined;
  $("#limit").value = Number.isInteger(limit) ? limit : "";
  submitAction = execute;
  $("#action").showModal();
}
$("#close").onclick = () => $("#action").close();
$("#drainReason").oninput = (event) => event.target.setCustomValidity("");
$("#actionForm").onsubmit = async (e) => {
  e.preventDefault();
  const reason = $("#drainReason");
  if (reason.required && !reason.value.trim()) {
    reason.setCustomValidity(t("请填写下线原因。"));
    reason.reportValidity();
    return;
  }
  const execute = submitAction;
  $("#action").close();
  await execute(Number($("#limit").value));
};
function quickAction(r) {
  const cancel = current === "jobs",
    page = current;
  const op = cancel
    ? findOp("DELETE", "job/{job_id}", "slurm")
    : findOp("POST", "associations/", "slurmdb");
  if (!op) {
    message(t("服务端未提供此操作。"));
    return;
  }
  confirmAction(
    cancel ? t("取消作业") : t("调整 MaxJobs"),
    cancel
      ? t("作业 ") + r.job_id + " · " + r.name
      : [
          r.cluster,
          r.account,
          r.user || t("账户级"),
          r.partition || t("所有分区"),
        ].join(" / "),
    cancel ? undefined : maxJobs(r),
    async (n) => {
      try {
        if (cancel)
          await call(op.path.replace("{job_id}", String(r.job_id)), op.method);
        else
          await call(op.path, op.method, {
            associations: [
              {
                id: r.id,
                cluster: r.cluster,
                account: r.account,
                user: r.user,
                partition: r.partition,
                max: {
                  jobs: {
                    active:
                      limitSchema(op).type === "integer"
                        ? n
                        : { set: true, number: n },
                  },
                },
              },
            ],
          });
        if (current === page) {
          await navigate(page);
          if (!$("#message").textContent && !cancel) {
            const fresh = data.find((item) => item.id === r.id);
            message(
              fresh && maxJobs(fresh) === n
                ? t("已核验 MaxJobs = ") + n
                : t("请求已受理，但回读尚未确认新限额。"),
            );
          } else if (!$("#message").textContent)
            message(t("取消请求已受理，列表已刷新。"));
        }
      } catch (e) {
        message(e.message, "error");
      }
    },
  );
}
function resolve(schema, document = spec) {
  if (!schema?.$ref) return schema || {};
  return (
    schema.$ref
      .slice(2)
      .split("/")
      .reduce((obj, k) => obj?.[k], document) || schema
  );
}
let readBody;
function setBody(o, value) {
  const schema = resolve(o.op.requestBody).content?.["application/json"]
    ?.schema;
  readBody = bodyEditor($("#bodyFields"), schema, resolve, t, value);
}
function setRecordEditor(op, row, node) {
  const schema = resolve(
    resolve(op.op.requestBody).content?.["application/json"]?.schema,
  );
  if (!schema.properties) {
    setBody(op);
    return;
  }
  const root = $("#bodyFields"),
    grid = el("div", null, "job-edit-fields");
  root.replaceChildren(grid);
  const fields = node ? {
    features: "可用特性", features_act: "活动特性", weight: "节点权重", reason: "状态原因", comment: "备注",
  } : {
    name: "作业名称",
    partition: "分区",
    time_limit: "时限（分钟）",
    priority: "优先级",
    account: "账户",
    qos: "QoS",
    comment: "备注",
  };
  const remaining = { ...schema.properties },
    changes = [];
  for (const [key, title] of Object.entries(fields)) {
    const property = resolve(remaining[key]);
    if (!remaining[key] || property.readOnly) continue;
    const timed = ["time_limit", "priority", "weight"].includes(key);
    const strings = ["features", "features_act"].includes(key) && property.type === "array" &&
      resolve(property.items).type === "string" && !resolve(property.items).enum;
    if (timed && !(property.type === "integer" || property.properties?.number))
      continue;
    if (!timed && !strings && property.type !== "string") continue;
    delete remaining[key];
    const label = el("label", t(title)),
      input = el(key === "comment" ? "textarea" : "input");
    input.dataset.jobField = key;
    let value = key === "features_act" ? row.active_features ?? row.features_act : row[key];
    const unlimited = timed && property.properties?.infinite ? el("input") : null;
    if (timed) {
      input.type = "number";
      input.min = "0";
      input.step = "1";
      if (value && typeof value === "object") {
        if (value.infinite) input.placeholder = t("无限制");
        value = value.set && !value.infinite ? value.number : "";
      }
    }
    if (strings) {
      value = Array.isArray(value) ? value.join(", ") : value;
      input.placeholder = t("用逗号分隔");
    }
    const original = String(value ?? "");
    input.value = original;
    label.append(input);
    grid.append(label);
    const wasUnlimited = Boolean(unlimited && row[key]?.infinite);
    if (unlimited) {
      unlimited.type = "checkbox";
      unlimited.checked = input.disabled = wasUnlimited;
      unlimited.onchange = () => { input.disabled = unlimited.checked; };
      const option = el("label", null, "job-time-unlimited");
      option.append(unlimited, document.createTextNode(t("无限制")));
      const group = el("div", null, "number-with-limit");
      label.replaceWith(group);
      group.append(label, option);
    }
    changes.push((patch) => {
      if (unlimited?.checked) {
        if (!wasUnlimited) patch[key] = { infinite: true };
        return;
      }
      if (input.value === original && !wasUnlimited) return;
      if (!timed) {
        patch[key] = strings ? input.value.split(",").map(v => v.trim()).filter(Boolean) : input.value;
        return;
      }
      if (!input.value || !input.validity.valid)
        throw Error(t(title) + " · " + t("请输入有效数字"));
      patch[key] = property.properties?.number
        ? { set: true, number: input.valueAsNumber }
        : input.valueAsNumber;
    });
  }
  const more = el("details"),
    extra = el("div");
  more.append(el("summary", t("高级")), extra);
  if (Object.keys(remaining).length) root.append(more);
  let readExtra;
  more.ontoggle = () => {
    if (more.open && !readExtra)
      readExtra = bodyEditor(
        extra,
        { type: "object", properties: remaining },
        resolve,
        t,
        undefined,
        true,
      );
  };
  readBody = () => {
    const patch = readExtra ? readExtra() : {};
    changes.forEach((add) => add(patch));
    if (!Object.keys(patch).length) throw Error(t("没有需要保存的修改"));
    return patch;
  };
}
$("#dismissTask").onclick = () => $("#taskDialog").close();
$("#taskDialog").onclose = () => {
  if (!$("#taskDialog").open) {
    selected = null;
    $("#resultView").replaceChildren();
    if ($("#taskDialog").dataset.changed === "yes") {
      delete $("#taskDialog").dataset.changed;
      if (current) navigate(current);
    }
  }
};
function choose(o, record) {
  $("#taskScroll").scrollTop = 0;
  selected = o;
  $("#resultView").replaceChildren();
  $("#opName").textContent = $("#runOperation").textContent = t(
    describe(o).title,
  );
  taskFeedback("");
  if (!$("#taskDialog").open) $("#taskDialog").showModal();
  const params = $("#params");
  params.replaceChildren();
  const list = o.params.map((p) => resolve(p));
  for (const key of o.path.matchAll(/\{([^}]+)\}/g))
    if (!list.some((p) => p.in === "path" && p.name === key[1]))
      list.push({ name: key[1], in: "path", required: true });
  const advanced = el("details", null, "advanced");
  const extraParams = el("div", null, "schema-fields");
  advanced.append(el("summary", t("高级")), extraParams);
  for (const param of list) {
    const p = { ...param, schema: resolve(param.schema) };
    const label = el("label", fieldLabel(p.name) + (p.required ? " *" : ""));
    const input = el(
      p.schema?.enum || p.schema?.type === "boolean" ? "select" : "input",
    );
    if (input.tagName === "SELECT")
      for (const v of ["", ...(p.schema.enum || ["true", "false"])])
        input.add(new Option(v, v));
    else if (["number", "integer"].includes(p.schema?.type)) {
      input.type = "number";
      input.step = p.schema.type === "integer" ? "1" : "any";
    }
    input.dataset.key = p.name;
    input.dataset.location = p.in;
    input.required = Boolean(p.required);
    input.placeholder = p.description || p.schema?.type || "";
    label.append(input);
    const common =
      p.required ||
      p.in === "path" ||
      [
        "account",
        "user",
        "partition",
        "cluster",
        "name",
        "job_id",
        "start_time",
        "end_time",
        "users",
        "accounts",
      ].includes(p.name);
    (common || list.length <= 2 ? params : extraParams).append(label);
  }
  if (extraParams.childElementCount) params.append(advanced);
  $("#bodyBlock").hidden = !o.op.requestBody;
  if (o.op.requestBody) {
    const editPath = o.path.match(/^\/slurm\/v[\d.]+\/(job|node)\/\{(job_id|node_name)\}\/?$/);
    if (o.method === "POST" && editPath) {
      const node = editPath[1] === "node";
      const key = node ? "name" : "job_id";
      const target = params.querySelector('[data-key="' + editPath[2] + '"]');
      const load = (row) => setRecordEditor(o, row || {}, node);
      if (record) {
        target.value = String(record[key]);
        target.readOnly = true;
      } else {
        const list = el("datalist");
        list.id = "editRecordChoices";
        for (const row of data) list.append(new Option(row.name, String(row[key])));
        target.setAttribute("list", list.id);
        params.append(list);
        target.oninput = () => load(data.find(row => String(row[key]) === target.value));
      }
      load(record);
      $("#runOperation").textContent = t("保存修改");
    } else setBody(o);
  }
}
$("#request").onsubmit = (e) => {
  e.preventDefault();
  const o = selected;
  let path = o.path,
    body;
  const query = new URLSearchParams();
  try {
    for (const input of $$("#params [data-key]"))
      if (input.value) {
        if (input.dataset.location === "path") {
          if ([".", ".."].includes(input.value) || input.value.includes("/"))
            throw Error(t("无效的路径参数"));
          path = path.replace(
            "{" + input.dataset.key + "}",
            encodeURIComponent(input.value),
          );
        } else query.append(input.dataset.key, input.value);
      }
    if (!$("#bodyBlock").hidden) {
      body = readBody();
      if (
        !o.op.requestBody?.required &&
        body &&
        typeof body === "object" &&
        !Object.keys(body).length
      )
        body = undefined;
    }
    if (o.op.requestBody?.required && body === undefined)
      throw Error(t("请填写请求体"));
  } catch (err) {
    taskFeedback(err.message, "error");
    return;
  }
  if (query.size) path += "?" + query;
  const execute = async () => {
    $("#request button.primary").disabled = true;
    message("");
    try {
      const result = await call(path, o.method, body);
      if (selected === o) {
        taskFeedback(t("操作成功"), "success");
        showResult($("#resultView"), result);
        if (describe(o).confirm) $("#taskDialog").dataset.changed = "yes";
      }
    } catch (err) {
      if (selected === o) {
        taskFeedback(err.message, "error");
      }
    } finally {
      $("#request button.primary").disabled = false;
    }
  };
  if (!describe(o).confirm) execute();
  else
    confirmAction(
      t(describe(o).title),
      [
        $("#address").textContent,
        ...Array.from($("#params").querySelectorAll("[data-key]"))
          .filter((i) => i.value)
          .map((i) => i.dataset.key + " = " + i.value),
        ...summarize(body),
      ].join("\n"),
      undefined,
      execute,
    );
};
function summarize(value, prefix = "") {
  if (value === undefined) return [];
  if (value !== null && typeof value === "object")
    return Object.entries(value).flatMap(([k, v]) =>
      summarize(v, prefix ? prefix + "." + k : k),
    );
  return [prefix + " = " + String(value)];
}
const recordColumns = {
  reservations: ["name", "partition", "node_list", "start_time", "end_time"],
  licenses: ["LicenseName", "Total", "Used", "Free"],
  qos: ["name", "description", "priority"],
  clusters: ["name", "nodes", "rpc_version"],
  wckeys: ["name", "user", "cluster"],
  instances: ["node_name", "cluster", "instance_id", "instance_type"],
  TRES: ["name", "type", "count"],
  jobs: ["job_id", "name", "account", "partition"],
};
function showRecords(parent, key, rows, display) {
  const table=el("table"),head=el("tr"),body=el("tbody");
  const wrap=el("div",null,"overflow");
  const defaults=recordColumns[key];
  const extras = ["qos","state","user","cluster","description","flags","priority","start_time","end_time"]
    .filter(k => !defaults.includes(k) && rows.some(row => jobValue(row,k) != null));
  const fields=[...defaults,...extras].map(k=>[k,fieldLabel(k)]);
  const view=parent.closest("#resourceResult") ? listView(current+"/"+key,defaults) :
    {filters:new Map(),visible:new Set(defaults),search:"",sort:"",direction:1};
  const tools=el("div",null,"record-tools");
  const search=el("input"), filters=el("div",null,"record-filters");
  search.type="search"; search.placeholder=t("搜索当前列表"); search.value=view.search;
  search.setAttribute("aria-label",t("筛选列表"));
  const options = el("div", null, "column-options");
  options.setAttribute("role", "group");
  tools.append(search, filters, options);
  const filterKeys = ({
    jobs:["account","partition"], reservations:["partition"], licenses:["LicenseName"],
    qos:["name"], clusters:["name"], wckeys:["cluster","user"], instances:["cluster","instance_type"], TRES:["type"],
  })[key];
  const valueOf=(r,k)=>jobValue(r,k);
  listTools(filters,options,fields,filterKeys,rows,view,valueOf,paint,()=>{
    search.value=view.search="";
  });
  search.oninput=()=>{view.search=search.value;paint();};
  table.createTHead().append(head);
  table.append(body); wrap.append(table); parent.append(tools,wrap);
  function paint() {
    body.replaceChildren();
    listHeader(head,fields,view,paint);
    const keys=fields.map(([k])=>k);
    const query=view.search.toLowerCase().trim();
    const visible=rows.filter(r=>matchesFilters(view,r,valueOf) &&
      fields.some(([k])=>String(valueOf(r,k)??"").toLowerCase().includes(query)));
    if(!visible.length) {
      const empty=body.insertRow().insertCell(); empty.colSpan=keys.length+1;
      empty.textContent=t("暂无匹配记录");
    }
    for(const record of sortList(visible,view,valueOf)) {
      const tr = el("tr");
      for (const k of keys) {
        const v = record[k];
        const text = Array.isArray(v)
          ? v.join(", ")
          : typeof v === "object" && v !== null
            ? number(v)
            : v;
        tr.append(el("td", text ?? "—"));
      }
      const td = el("td"),
        detail = el("tr"),
        cell = el("td");
      cell.colSpan = keys.length + 1;
      detail.append(cell);
      detail.hidden = true;
      const toggle = actionButton("查看", () => {
        detail.hidden = !detail.hidden;
        if (!detail.hidden && !cell.childElementCount)
          display(cell, t("记录详情"), record, 0);
      });
      const detailId = key === "jobs" && ["jobs", "history"].includes(current) ? record.job_id
        : key === "clusters" && current === "clusters" ? record.name : null;
      const detailOp = detailId != null ? pageOperations(current).find(isPageDetail) : null;
      td.append(detailOp ? recordDetailButton(detailOp, detailId) : toggle);
      if (parent.closest("#resourceResult")) {
        for (const op of pageOperations(current)) {
          const param = op.path.match(/\{([^}]+)\}/)?.[1];
          if (!param || (detailOp && isPageDetail(op))) continue;
          const value =
            param === "job_id"
              ? record.job_id
              : param === "id"
                ? record.id
                : record.name;
          if (value == null) continue;
          td.append(
            actionButton(describe(op).title, () => {
              choose(op);
              const input = [...$("#params").querySelectorAll("[data-key]")].find(
                (i) => i.dataset.key === param,
              );
              if (input) input.value = value;
            }),
          );
        }
      }
      tr.append(td);
      body.append(tr, detail);
    }
    fitColumns(table, fields, view, options);
  }
  paint();
}
function fieldLabel(key) {
  const names = {
    name: "名称",
    description: "说明",
    user: "用户",
    account: "账户",
    cluster: "集群",
    job_id: "作业 ID",
    partition: "分区",
    node_list: "节点",
    priority: "优先级",
    count: "数量",
    type: "类型",
    LicenseName: "许可证",
    Used: "已用",
    Free: "可用",
    Total: "总数",
    script: "作业脚本",
    organization: "组织",
    time_limit: "时间限制",
    node_name: "节点",
    start_time: "开始时间",
    end_time: "结束时间",
  };
  return names[key] ? t(names[key]) : key;
}
function showResult(target, result, recordDetails = false) {
  target.replaceChildren();
  function display(parent, key, value, depth) {
    if (recordDetails && depth === 0 && ["jobs", "nodes", "clusters"].includes(key) && Array.isArray(value)) {
      if (!value.length) parent.append(el("p", t("未返回记录")));
      for (const item of value) {
        const label = key === "jobs" ? t("作业 ID") + " " + item.job_id : t(key === "clusters" ? "集群" : "节点") + " " + item.name;
        display(parent, label, item, 0);
      }
      return;
    }
    if (
      depth === 0 &&
      recordColumns[key] &&
      Array.isArray(value) &&
      value.every((r) => r && typeof r === "object")
    ) {
      showRecords(parent, key, value, display);
      return;
    }
    if (value === null || typeof value !== "object") {
      const row = el("div", null, "detail-field");
      row.append(el("strong", key), el("span", value ?? "—"));
      parent.append(row);
      return;
    }
    const box = el("details"),
      entries = Object.entries(value);
    box.append(
      el("summary", key + (Array.isArray(value) ? " · " + entries.length : "")),
    );
    parent.append(box);
    let loaded = false;
    function expand() {
      if (loaded) return;
      loaded = true;
      if (!entries.length) {
        box.append(el("p", t("未返回记录")));
        return;
      }
      for (const [k, v] of entries) {
        const title = Array.isArray(value)
          ? String(v?.name || v?.job_id || v?.account || Number(k) + 1)
          : k;
        display(box, title, v, depth + 1);
      }
    }
    box.ontoggle = () => {
      if (box.open) expand();
    };
    if (depth === 0) {
      expand();
      box.open = true;
    }
  }
  for (const [k, v] of Object.entries(result || {}))
    if (
      !["meta", "errors", "warnings"].includes(k) ||
      (k !== "meta" && v?.length)
    )
      display(target, k, v, 0);
  if (!target.childElementCount) target.append(el("p", t("操作成功")));
}
const suggestionSources = {
  partition: ["partitions", "slurm"],
  account: ["accounts", "slurmdb"],
  user: ["users", "slurmdb"],
  node: ["nodes", "slurm"],
  cluster: ["clusters", "slurmdb"],
  qos: ["qos", "slurmdb"],
  job_id: ["jobs", "slurm"],
};
const suggestionCache = new WeakMap();
let nextList = 0;

async function suggest(input, list, key) {
  const target = connection;
  const values = new Set();
  const add = (v) => {
    if (Array.isArray(v)) v.forEach(add);
    else if (typeof v === "number" || (typeof v === "string" && v && v !== "—"))
      values.add(String(v));
  };
  const show = () => list.replaceChildren(...Array.from(values).sort().map(v => new Option(v, v)));
  if (input.id === "search") {
    for (const row of data) cells(row).forEach(add);
    show();
    return;
  }
  if (!target) return;
  const [resource, group] = suggestionSources[key];
  const name = key === "job_id" ? key : "name";
  for (const row of data) {
    add(row[key]);
    if (current === resource) add(row[name]);
    if (key === "user") add(row.user_name);
  }
  show();
  if (current === resource) return;
  const op = findOp("GET", resource + "/", group);
  if (!op) return;
  if (!suggestionCache.has(target)) suggestionCache.set(target, new Map());
  const cache = suggestionCache.get(target);
  let entry = cache.get(op.path);
  if (!entry || Date.now() >= entry.expires) {
    entry = {
      expires: Date.now() + 60000,
      values: call(op.path, "GET", undefined, target).then(result =>
        (result[resource] || []).map(row => row[name])),
    };
    cache.set(op.path, entry);
  }
  try {
    const names = await entry.values;
    if (connection === target && input.isConnected) {
      names.forEach(add);
      show();
    }
  } catch {
    if (cache.get(op.path) === entry) cache.delete(op.path);
  }
}

function enhanceInput(input) {
  if (input.closest(".clear-field") || input.readOnly ||
      !(input.tagName === "TEXTAREA" || ["text", "password", "url", "search", "number"].includes(input.type))) return;
  const wrap = el("span", null, "clear-field");
  input.before(wrap);
  wrap.append(input);
  if (!input.placeholder) input.placeholder = " ";
  const button = el("button", "×", "clear-input");
  button.type = "button";
  button.dataset.ariaLabel = "清空输入";
  button.setAttribute("aria-label", t("清空输入"));
  button.onclick = (event) => {
    event.preventDefault();
    input.value = "";
    input.focus();
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  wrap.append(button);
  const field = input.dataset.jobField || input.dataset.key || input.closest("fieldset")?.dataset.field || "";
  const key = field.replace(/_name$/, "");
  if (!input.hasAttribute("list") && input.tagName === "INPUT" &&
      (input.id === "search" || Object.hasOwn(suggestionSources, key))) {
    const list = el("datalist");
    list.id = "choices-" + ++nextList;
    wrap.append(list);
    input.setAttribute("list", list.id);
    input.addEventListener("focus", () => suggest(input, list, key));
  }
}

document.querySelectorAll("input, textarea").forEach(enhanceInput);
const editorObserver = new MutationObserver(records => {
  for (const record of records)
    for (const node of record.addedNodes) {
      if (!(node instanceof Element) || !node.isConnected) continue;
      if (node.matches("input, textarea")) enhanceInput(node);
      else node.querySelectorAll("input, textarea").forEach(enhanceInput);
    }
});
editorObserver.observe($("#request"), { childList: true, subtree: true });

applyPreferences();
disconnect();
try {
  const res = await fetch("./settings");
  if (res.ok) {
    const settings = await res.json();
    forwarding = settings.forwarding === true;
    const preset = settings.endpoint || "";
    addEndpointChoice(preset);
    if (!$("#endpoint").value) $("#endpoint").value = preset;
  }
} catch {
  /* Static deployments accept a manually supplied endpoint. */
}

try {
  const address = localStorage.getItem(addressKey);
  if (address) {
    addEndpointChoice(address);
    $("#endpoint").value = address;
    $("#rememberAddress").checked = true;
  }
  $("#rememberToken").checked = Boolean(savedCredential());
  fillMatchingToken();
} catch {
  /* A connection can still be made with storage disabled. */
}

if (link.has("endpoint")) {
  try {
    $("#endpoint").value = normalize(link.get("endpoint"));
    fillMatchingToken();
  } catch {
    $("#endpoint").value = "";
    $("#token").value = "";
    message(t("无法解析链接中的地址"));
  }
}

try {
  await restoreSession();
} finally {
  delete document.body.dataset.starting;
}
