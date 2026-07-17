const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getCLIInfo: () => ipcRenderer.invoke('get-cli-info'),
  getActionPreference: () => ipcRenderer.invoke('get-action-preference'),
  setActionPreference: (params) => ipcRenderer.invoke('set-action-preference', params),
  getProfileStatus: () => ipcRenderer.invoke('get-profile-status'),
  switchProfile: (params) => ipcRenderer.invoke('switch-profile', params),
  getProfileInstances: () => ipcRenderer.invoke('get-profile-instances'),
  launchProfileInstance: (params) => ipcRenderer.invoke('launch-profile-instance', params),
  saveProfile: (params) => ipcRenderer.invoke('save-profile', params),
  deleteProfile: (params) => ipcRenderer.invoke('delete-profile', params),
  getProfileWorkspaceOptions: (params) => ipcRenderer.invoke('get-profile-workspace-options', params),
  setProfileWorkspace: (params) => ipcRenderer.invoke('set-profile-workspace', params),
  chooseWorkspaceFolder: () => ipcRenderer.invoke('choose-workspace-folder'),
  killProfileInstance: (params) => ipcRenderer.invoke('kill-profile-instance', params),
});
