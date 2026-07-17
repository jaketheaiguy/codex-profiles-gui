const { ACTIONS, describeUsageWindow, getCardPrompt, normalizeStoredAction } = window.ProfileUI;

const POLL_INTERVAL_MS = 10_000;

let currentProfiles = [];
let profileInstances = {};
let selectedAction = ACTIONS.SWITCH_RESTART;
let refreshInFlight = false;
let workspaceModalState = null;
let currentSessionEmail = '';
let cliInfoState = { packageName: 'codex-profiles', version: '', available: false, error: '' };

const elements = {
  refreshButton: document.getElementById('btn-refresh'),
  helpButton: document.getElementById('btn-open-help'),
  actionSelect: document.getElementById('action-select'),
  activeSection: document.getElementById('active-profile-section'),
  activeContainer: document.getElementById('active-profile-container'),
  profilesListLabel: document.getElementById('profiles-list-label'),
  profilesGrid: document.getElementById('profiles-grid'),
  newProfileLabel: document.getElementById('new-profile-label'),
  saveNewProfile: document.getElementById('btn-save-new-profile'),
  currentSessionEmail: document.getElementById('current-session-email'),
  loadingOverlay: document.getElementById('loading-overlay'),
  loadingTitle: document.getElementById('loading-title'),
  loadingMessage: document.getElementById('loading-message'),
  announcer: document.getElementById('announcer'),
  workspaceModal: document.getElementById('workspace-modal'),
  workspaceModalTitle: document.getElementById('workspace-modal-title'),
  workspaceModalSubtitle: document.getElementById('workspace-modal-subtitle'),
  workspaceOptions: document.getElementById('workspace-options'),
  workspaceCustomPath: document.getElementById('workspace-custom-path'),
  browseWorkspaceButton: document.getElementById('btn-browse-workspace'),
  closeWorkspaceModalButton: document.getElementById('btn-close-workspace-modal'),
  cancelWorkspaceButton: document.getElementById('btn-cancel-workspace'),
  saveWorkspaceButton: document.getElementById('btn-save-workspace'),
  helpModal: document.getElementById('help-modal'),
  helpModalCliVersion: document.getElementById('help-modal-cli-version'),
  closeHelpModalButton: document.getElementById('btn-close-help-modal'),
};

function showLoading(title, message) {
  elements.loadingTitle.textContent = title;
  elements.loadingMessage.textContent = message;
  elements.loadingOverlay.classList.remove('hidden');
}

function hideLoading() {
  elements.loadingOverlay.classList.add('hidden');
}

function announce(message) {
  elements.announcer.textContent = '';
  window.setTimeout(() => { elements.announcer.textContent = message; }, 0);
}

function profileName(profile) {
  return profile.label || profile.email || profile.id || 'Unnamed profile';
}

function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function getRunningInstance(profile) {
  return profileInstances[profile.id] || null;
}

function getStateBadge(profile) {
  const running = Boolean(getRunningInstance(profile)?.isRunning);
  if (selectedAction === ACTIONS.LAUNCH && running) {
    return 'Instance Running';
  }
  if (selectedAction !== ACTIONS.LAUNCH && profile.is_current) {
    return 'Active';
  }
  return '';
}

function createUsage(profile) {
  const container = createElement('div', 'usage');
  const usage = profile.usage;
  if (profile.error || !usage || usage.state !== 'ok') {
    container.append(createElement('p', 'usage-unavailable', profile.error || 'Usage unavailable'));
    return container;
  }

  const windows = [];
  for (const bucket of Array.isArray(usage.buckets) ? usage.buckets : []) {
    const prefix = usage.buckets.length > 1 ? `${bucket.label || bucket.id} · ` : '';
    if (bucket.five_hour) windows.push(describeUsageWindow(`${prefix}5 hour`, bucket.five_hour));
    if (bucket.weekly) windows.push(describeUsageWindow(`${prefix}Weekly`, bucket.weekly));
  }

  if (windows.length === 0) {
    container.append(createElement('p', 'usage-unavailable', 'No usage windows reported'));
    return container;
  }

  for (const usageWindow of windows) {
    const row = createElement('div', 'usage-row');
    const heading = createElement('div', 'usage-heading');
    heading.append(
      createElement('span', 'usage-label', usageWindow.label),
      createElement('span', 'usage-detail', usageWindow.detail),
    );
    const track = createElement('div', 'usage-track');
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', `${usageWindow.label} usage remaining`);
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    track.setAttribute('aria-valuenow', String(Math.round(usageWindow.percent)));
    const fill = createElement('div', 'usage-fill');
    fill.style.width = `${usageWindow.percent}%`;
    track.append(fill);
    row.append(heading, track);
    container.append(row);
  }
  return container;
}

function createProfileSummary(profile) {
  const content = createElement('div', 'profile-content');
  const header = createElement('div', 'profile-header-row');
  header.append(createElement('span', 'profile-label', profileName(profile)));
  const badgeText = getStateBadge(profile);
  if (badgeText) {
    header.append(createElement('span', 'state-badge', badgeText));
  }
  const details = createElement('div', 'profile-details');
  if (profile.email) details.append(createElement('span', 'profile-email', profile.email));
  details.append(createElement('span', 'profile-plan', profile.plan || 'Free'));
  if (profile.is_api_key) details.append(createElement('span', 'profile-plan', 'API key'));
  content.append(header, details, createUsage(profile));
  return content;
}

function createActionButton(className, text, title, handler) {
  const button = createElement('button', className, text);
  button.type = 'button';
  button.title = title;
  button.addEventListener('click', handler);
  return button;
}

function createManagementActions(profile) {
  const actions = createElement('div', 'profile-actions');
  actions.append(
    createActionButton(
      'btn btn-action btn-action-save',
      'Save Current',
      `Save current credentials to ${profileName(profile)}`,
      () => saveExistingProfile(profile),
    ),
    createActionButton(
      'btn btn-action btn-action-delete',
      'Delete Save',
      `Delete saved profile ${profileName(profile)}`,
      () => deleteProfile(profile),
    ),
  );

  const running = Boolean(getRunningInstance(profile)?.isRunning);
  if (selectedAction === ACTIONS.LAUNCH && running) {
    actions.append(
      createActionButton(
        'btn btn-action btn-action-kill',
        'Kill Process',
        `Kill the tracked Codex instance for ${profileName(profile)}`,
        () => killTrackedInstance(profile),
      ),
    );
  }

  actions.append(
    createActionButton(
      'btn btn-action btn-action-workspace',
      'Set Workspace',
      profile.workspaceButtonTooltip || 'Default Workspace',
      () => openWorkspaceModal(profile),
    ),
  );
  return actions;
}

function setPromptState(card, prompt, profile, active) {
  card.classList.toggle('is-focused', active);
  prompt.textContent = getCardPrompt(
    selectedAction,
    active,
    Boolean(getRunningInstance(profile)?.isRunning),
  );
}

function createActionCard(profile) {
  const card = createElement('article', 'profile-card action-card');
  if (selectedAction === ACTIONS.LAUNCH) card.classList.add('launch-card');
  if (getRunningInstance(profile)?.isRunning) card.classList.add('is-running-card');

  const button = createElement('button', 'profile-card-target');
  button.type = 'button';
  button.append(createProfileSummary(profile));

  const prompt = createElement('span', 'card-prompt');
  button.append(prompt);
  setPromptState(card, prompt, profile, false);

  button.addEventListener('focus', () => setPromptState(card, prompt, profile, true));
  button.addEventListener('blur', () => setPromptState(card, prompt, profile, false));
  button.addEventListener('click', () => runProfileAction(profile));

  card.append(button, createManagementActions(profile));
  return card;
}

function createActiveCard(profile) {
  const card = createElement('article', 'profile-card active-profile');
  card.append(createProfileSummary(profile), createManagementActions(profile));
  return card;
}

function renderProfiles({ focusFirst = false } = {}) {
  elements.activeContainer.replaceChildren();
  elements.profilesGrid.replaceChildren();

  if (currentProfiles.length === 0) {
    const empty = createElement('div', 'empty-state');
    empty.append(
      createElement('h2', '', 'No profiles saved'),
      createElement('p', '', 'Sign in to Codex, then save the current session with a label.'),
    );
    elements.activeSection.classList.add('hidden');
    elements.profilesGrid.append(empty);
    return;
  }

  if (selectedAction === ACTIONS.LAUNCH) {
    elements.activeSection.classList.add('hidden');
    elements.profilesListLabel.textContent = 'Launch Instance';
    currentProfiles.forEach((profile) => elements.profilesGrid.append(createActionCard(profile)));
  } else {
    const activeProfile = currentProfiles.find((profile) => profile.is_current);
    const inactiveProfiles = currentProfiles.filter((profile) => !profile.is_current);
    elements.activeSection.classList.toggle('hidden', !activeProfile);
    elements.profilesListLabel.textContent = 'Switch Profile';
    if (activeProfile) elements.activeContainer.append(createActiveCard(activeProfile));
    inactiveProfiles.forEach((profile) => elements.profilesGrid.append(createActionCard(profile)));
    if (inactiveProfiles.length === 0) {
      elements.profilesGrid.append(createElement('p', 'list-note', 'No other saved profiles.'));
    }
  }

  if (focusFirst) elements.profilesGrid.querySelector('.profile-card-target')?.focus();
}

function renderCurrentSessionEmail() {
  if (!elements.currentSessionEmail) return;
  elements.currentSessionEmail.textContent = currentSessionEmail ? `(${currentSessionEmail})` : '';
}

function sizeActionSelect() {
  if (!elements.actionSelect) return;
  const selectedText = elements.actionSelect.options[elements.actionSelect.selectedIndex]?.text || '';
  const computed = window.getComputedStyle(elements.actionSelect);
  const measurer = document.createElement('span');
  measurer.style.position = 'absolute';
  measurer.style.visibility = 'hidden';
  measurer.style.whiteSpace = 'pre';
  measurer.style.font = computed.font;
  measurer.textContent = selectedText;
  document.body.append(measurer);
  const textWidth = Math.ceil(measurer.getBoundingClientRect().width);
  measurer.remove();
  elements.actionSelect.style.width = `${textWidth + 28}px`;
}

function renderHelpModal() {
  if (!elements.helpModalCliVersion) return;
  if (cliInfoState.available) {
    elements.helpModalCliVersion.textContent = `${cliInfoState.packageName} v${cliInfoState.version}`;
    return;
  }
  elements.helpModalCliVersion.textContent = cliInfoState.error
    ? `${cliInfoState.packageName} unavailable: ${cliInfoState.error}`
    : `Checking ${cliInfoState.packageName}…`;
}

function openHelpModal() {
  renderHelpModal();
  elements.helpModal.showModal();
}

function closeHelpModal() {
  if (elements.helpModal.open) elements.helpModal.close();
}

async function refreshProfiles({ showOverlay = false, focusFirst = false } = {}) {
  if (refreshInFlight) return;
  refreshInFlight = true;
  elements.refreshButton.classList.add('is-refreshing');
  if (showOverlay) showLoading('Loading profiles', 'Refreshing account usage…');
  try {
    const [statusResult, instanceResult] = await Promise.all([
      window.api.getProfileStatus(),
      window.api.getProfileInstances(),
    ]);
    if (!statusResult.success) throw new Error(statusResult.error || 'Unable to load profiles');
    currentProfiles = statusResult.profiles || [];
    currentSessionEmail = statusResult.currentSessionEmail || '';
    profileInstances = instanceResult.success ? (instanceResult.instances || {}) : {};
    renderCurrentSessionEmail();
    renderProfiles({ focusFirst });
    announce('Profile usage refreshed');
  } catch (error) {
    announce(`Refresh failed: ${error.message}`);
    if (showOverlay) window.alert(`Unable to refresh profiles: ${error.message}`);
  } finally {
    refreshInFlight = false;
    elements.refreshButton.classList.remove('is-refreshing');
    if (showOverlay) hideLoading();
  }
}

async function runProfileAction(profile) {
  const name = profileName(profile);
  if (selectedAction === ACTIONS.LAUNCH) {
    const running = Boolean(getRunningInstance(profile)?.isRunning);
    let restartExisting = false;
    if (running) {
      restartExisting = window.confirm(`${name} already has an instance launched by this app. Kill it and start a new one?`);
      if (!restartExisting) return;
    }
    showLoading(running ? 'Restarting instance' : 'Launching instance', `Opening Codex as ${name}…`);
    const result = await window.api.launchProfileInstance({
      profile: { id: profile.id, label: profile.label || '' },
      restartExisting,
    });
    hideLoading();
    if (!result.success) {
      window.alert(`Unable to launch Codex: ${result.error}`);
      return;
    }
    await refreshProfiles();
    announce(`Launched Codex for ${name}`);
    return;
  }

  const restartCodex = selectedAction === ACTIONS.SWITCH_RESTART;
  showLoading(
    'Switching profile',
    restartCodex ? `Switching to ${name} and restarting Codex…` : `Switching to ${name}…`,
  );
  const result = await window.api.switchProfile({
    label: profile.label || '',
    id: profile.label ? '' : profile.id,
    restartCodex,
  });
  hideLoading();
  if (!result.success) {
    window.alert(`Unable to switch profile: ${result.error}`);
    return;
  }
  await refreshProfiles();
  announce(`Switched to ${name}`);
}

async function saveExistingProfile(profile) {
  const label = profile.label;
  if (!label) {
    window.alert('This profile does not have a label to overwrite.');
    return;
  }
  if (!window.confirm(`Overwrite ${label} with the currently active Codex credentials?`)) return;
  showLoading('Saving profile', `Updating ${label}…`);
  const result = await window.api.saveProfile({ label });
  hideLoading();
  if (!result.success) {
    window.alert(`Unable to save profile: ${result.error}`);
    return;
  }
  await refreshProfiles();
}

async function deleteProfile(profile) {
  const name = profileName(profile);
  if (!window.confirm(`Delete the saved profile ${name}? This cannot be undone.`)) return;
  showLoading('Deleting profile', `Deleting ${name}…`);
  const result = await window.api.deleteProfile({
    label: profile.label || '',
    id: profile.label ? '' : profile.id,
  });
  hideLoading();
  if (!result.success) {
    window.alert(`Unable to delete profile: ${result.error}`);
    return;
  }
  await refreshProfiles();
}

async function killTrackedInstance(profile) {
  const name = profileName(profile);
  if (!window.confirm(`Kill the tracked Codex process for ${name}?`)) return;
  showLoading('Killing process', `Stopping the tracked Codex instance for ${name}…`);
  const result = await window.api.killProfileInstance({
    profile: { id: profile.id, label: profile.label || '' },
  });
  hideLoading();
  if (!result.success) {
    window.alert(`Unable to kill the tracked instance: ${result.error}`);
    return;
  }
  await refreshProfiles();
  announce(`Stopped the tracked instance for ${name}`);
}

async function saveNewProfile() {
  const label = elements.newProfileLabel.value.trim();
  if (!label) {
    elements.newProfileLabel.focus();
    return;
  }
  showLoading('Saving profile', `Saving the current session as ${label}…`);
  const result = await window.api.saveProfile({ label });
  hideLoading();
  if (!result.success) {
    window.alert(`Unable to save profile: ${result.error}`);
    return;
  }
  elements.newProfileLabel.value = '';
  await refreshProfiles();
  announce(`Saved profile ${label}`);
}

function closeWorkspaceModal() {
  if (elements.workspaceModal.open) elements.workspaceModal.close();
  workspaceModalState = null;
}

function renderWorkspaceOptions() {
  elements.workspaceOptions.replaceChildren();
  if (!workspaceModalState) return;

  for (const workspace of workspaceModalState.options) {
    const selectWorkspace = async (shouldAutoApply) => {
      if (!workspaceModalState) return;
      workspaceModalState.selectedPath = workspace.path;
      elements.workspaceCustomPath.value = workspace.path;
      renderWorkspaceOptions();
      if (shouldAutoApply) {
        await saveWorkspaceSelection();
      }
    };
    const option = createElement('label', 'workspace-option');
    const radio = createElement('input');
    radio.type = 'radio';
    radio.name = 'workspace-option';
    radio.value = workspace.path;
    radio.checked = workspace.path === workspaceModalState.selectedPath;
    radio.addEventListener('change', () => selectWorkspace(workspace.kind === 'default' || workspace.kind === 'suggested'));

    const body = createElement('span', 'workspace-option-body');
    body.append(
      createElement('span', 'workspace-option-title', workspace.label),
      createElement('span', 'workspace-option-kind', workspace.kind),
      createElement('span', 'workspace-option-path', workspace.path),
    );
    body.addEventListener('click', (event) => {
      event.preventDefault();
      void selectWorkspace(workspace.kind === 'default' || workspace.kind === 'suggested');
    });
    option.append(radio, body);
    elements.workspaceOptions.append(option);
  }
}

async function openWorkspaceModal(profile) {
  const result = await window.api.getProfileWorkspaceOptions({
    profile: { id: profile.id, label: profile.label || '' },
  });
  if (!result.success) {
    window.alert(`Unable to load workspace options: ${result.error}`);
    return;
  }

  workspaceModalState = {
    profile,
    options: result.workspaces || [],
    selectedPath: result.selectedWorkspacePath || result.suggestedWorkspacePath || '',
  };
  elements.workspaceModalTitle.textContent = `Set Workspace for ${profileName(profile)}`;
  elements.workspaceModalSubtitle.textContent = 'Choose which Codex workspace this profile should use for launched instances.';
  elements.workspaceCustomPath.value = workspaceModalState.selectedPath;
  renderWorkspaceOptions();
  elements.workspaceModal.showModal();
}

async function browseWorkspaceFolder() {
  const result = await window.api.chooseWorkspaceFolder();
  if (!result.success) {
    window.alert(`Unable to choose a workspace folder: ${result.error}`);
    return;
  }
  if (result.canceled) return;

  const customPath = result.workspacePath || '';
  if (!customPath) return;
  elements.workspaceCustomPath.value = customPath;
  if (workspaceModalState) {
    workspaceModalState.selectedPath = customPath;
    if (!workspaceModalState.options.some((workspace) => workspace.path === customPath)) {
      workspaceModalState.options = [
        ...workspaceModalState.options,
        { path: customPath, label: 'Custom Workspace', kind: 'custom' },
      ];
    }
    renderWorkspaceOptions();
  }
}

async function saveWorkspaceSelection() {
  if (!workspaceModalState || !workspaceModalState.selectedPath) {
    window.alert('Choose a workspace before saving.');
    return;
  }

  const profile = workspaceModalState.profile;
  showLoading('Saving workspace', `Updating the workspace for ${profileName(profile)}…`);
  const result = await window.api.setProfileWorkspace({
    profile: { id: profile.id, label: profile.label || '' },
    workspacePath: workspaceModalState.selectedPath,
  });
  hideLoading();
  if (!result.success) {
    window.alert(`Unable to save the workspace: ${result.error}`);
    return;
  }
  closeWorkspaceModal();
  announce(`Saved workspace for ${profileName(profile)}`);
  await refreshProfiles();
}

async function initialize() {
  const persistedAction = await window.api.getActionPreference();
  const legacyStoredAction = localStorage.getItem('profileAction');
  const storedAction = persistedAction.success && persistedAction.action
    ? persistedAction.action
    : legacyStoredAction;
  const legacyRestart = localStorage.getItem('autoRestartCodex');
  selectedAction = storedAction
    ? normalizeStoredAction(storedAction)
    : legacyRestart === 'false' ? ACTIONS.SWITCH : ACTIONS.SWITCH_RESTART;
  elements.actionSelect.value = selectedAction;
  if (legacyStoredAction && (!persistedAction.success || !persistedAction.action)) {
    void window.api.setActionPreference({ action: selectedAction });
    localStorage.removeItem('profileAction');
  }
  elements.actionSelect.addEventListener('change', () => {
    selectedAction = normalizeStoredAction(elements.actionSelect.value);
    elements.actionSelect.value = selectedAction;
    void window.api.setActionPreference({ action: selectedAction });
    sizeActionSelect();
    renderProfiles({ focusFirst: true });
  });

  sizeActionSelect();
  elements.refreshButton.addEventListener('click', () => refreshProfiles({ showOverlay: true }));
  elements.helpButton.addEventListener('click', openHelpModal);
  elements.saveNewProfile.addEventListener('click', saveNewProfile);
  elements.newProfileLabel.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') saveNewProfile();
  });

  elements.browseWorkspaceButton.addEventListener('click', browseWorkspaceFolder);
  elements.closeWorkspaceModalButton.addEventListener('click', closeWorkspaceModal);
  elements.cancelWorkspaceButton.addEventListener('click', closeWorkspaceModal);
  elements.saveWorkspaceButton.addEventListener('click', saveWorkspaceSelection);
  elements.workspaceModal.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeWorkspaceModal();
  });
  elements.closeHelpModalButton.addEventListener('click', closeHelpModal);
  elements.helpModal.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeHelpModal();
  });

  const cliInfo = await window.api.getCLIInfo();
  if (cliInfo.success) {
    cliInfoState = {
      packageName: cliInfo.packageName || 'codex-profiles',
      version: cliInfo.version || '',
      available: true,
      error: '',
    };
  } else {
    cliInfoState = {
      packageName: 'codex-profiles',
      version: '',
      available: false,
      error: cliInfo.error || 'unknown error',
    };
    window.alert(`The project-local codex-profiles dependency is unavailable. Run npm install.\n\n${cliInfo.error}`);
  }
  renderHelpModal();

  await refreshProfiles({ showOverlay: true, focusFirst: true });
  window.setInterval(() => {
    if (!document.hidden) refreshProfiles();
  }, POLL_INTERVAL_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshProfiles();
  });
}

document.addEventListener('DOMContentLoaded', initialize);
