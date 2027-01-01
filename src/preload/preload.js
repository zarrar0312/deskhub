// The small, safe bridge between the shell interface and the main process (Box 2 02-2.6).
// It exposes named functions only. It never exposes ipcRenderer, Node or the file system.
// The channel names are written out here because a sandboxed preload cannot import files;
// a unit test keeps this list equal to src/shared/constants.js.

const { contextBridge, ipcRenderer } = require('electron');

// Apply persisted theme before first paint (spec 12 §3) from main-process launch arg.
const themeArg = process.argv.find((arg) => arg.startsWith('--deskhub-theme='));
if (themeArg) {
  const initialTheme = themeArg.slice('--deskhub-theme='.length);
  if (initialTheme === 'light' || initialTheme === 'dark') {
    const applyThemeArg = () => {
      if (document.documentElement) {
        document.documentElement.setAttribute('data-theme', initialTheme);
      }
    };
    applyThemeArg();
    if (!document.documentElement) {
      window.addEventListener('DOMContentLoaded', applyThemeArg, { once: true });
    }
  }
}

const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

function listen(eventName) {
  return (callback) => {
    const handler = (event, payload) => callback(payload);
    ipcRenderer.on(`event:${eventName}`, handler);
    return () => ipcRenderer.removeListener(`event:${eventName}`, handler);
  };
}

contextBridge.exposeInMainWorld('deskhub', {
  app: {
    getInfo: call('app:getInfo'),
    getDiagnostics: call('app:getDiagnostics'),
    openDataFolder: call('app:openDataFolder'),
    quit: call('app:quit'),
    setTitle: call('app:setTitle'),
    copyText: call('app:copyText'),
  },
  settings: {
    get: call('settings:get'),
    set: call('settings:set'),
    resetToDefaults: call('settings:resetToDefaults'),
  },
  theme: {
    get: call('theme:get'),
    set: call('theme:set'),
  },
  notifications: {
    list: call('notifications:list'),
    refresh: call('notifications:refresh'),
    markRead: call('notifications:markRead'),
    markAllRead: call('notifications:markAllRead'),
    openUrl: call('notifications:openUrl'),
  },
  accounts: {
    list: call('accounts:list'),
    switch: call('accounts:switch'),
    logoutCurrent: call('accounts:logoutCurrent'),
    add: call('accounts:add'),
  },
  profile: {
    chooseAvatar: call('profile:chooseAvatar'),
  },
  profiles: {
    list: call('profiles:list'),
    create: call('profiles:create'),
    rename: call('profiles:rename'),
    remove: call('profiles:remove'),
    select: call('profiles:select'),
    loginGoogle: call('profiles:loginGoogle'),
  },
  auth: {
    signIn: call('auth:signIn'),
    cancel: call('auth:cancel'),
    configStatus: call('auth:configStatus'),
    getSession: call('auth:getSession'),
    logout: call('auth:logout'),
  },
  platforms: {
    list: call('platforms:list'),
    addUrl: call('platforms:addUrl'),
    openOfficialSite: call('platforms:openOfficialSite'),
    rename: call('platforms:rename'),
    remove: call('platforms:remove'),
    restore: call('platforms:restore'),
  },
  home: {
    getState: call('home:getState'),
    setPrefs: call('home:setPrefs'),
    addCategory: call('home:addCategory'),
    renameCategory: call('home:renameCategory'),
    moveCategory: call('home:moveCategory'),
    deleteCategory: call('home:deleteCategory'),
    updateMeta: call('home:updateMeta'),
    setOrder: call('home:setOrder'),
    setHidden: call('home:setHidden'),
    saveLayout: call('home:saveLayout'),
    renameLayout: call('home:renameLayout'),
    deleteLayout: call('home:deleteLayout'),
    pushRewind: call('home:pushRewind'),
    setAskPair: call('home:setAskPair'),
    readClipboardUrl: call('home:readClipboardUrl'),
  },
  icons: {
    listCached: call('icons:listCached'),
    fetchForUrl: call('icons:fetchForUrl'),
  },
  peek: {
    get: call('peek:get'),
    clearAll: call('peek:clearAll'),
  },
  views: {
    open: call('views:open'),
    show: call('views:show'),
    close: call('views:close'),
    sleep: call('views:sleep'),
    wake: call('views:wake'),
    reload: call('views:reload'),
    captureTab: call('views:captureTab'),
    setBounds: call('views:setBounds'),
    setLayout: call('views:setLayout'),
    zoom: call('views:zoom'),
    listOpen: call('views:listOpen'),
    openInBrowser: call('views:openInBrowser'),
    loadAuthUrl: call('views:loadAuthUrl'),
    hideAll: call('views:hideAll'),
  },
  data: {
    clearLogins: call('data:clearLogins'),
    clearEverything: call('data:clearEverything'),
  },
  overlay: {
    setOverlayActive: call('overlay:setOverlayActive'),
  },
  library: {
    list: call('library:list'),
    read: call('library:read'),
    addText: call('library:addText'),
    saveEditedImage: call('library:saveEditedImage'),
    rename: call('library:rename'),
    remove: call('library:remove'),
    copy: call('library:copy'),
    downloadFormats: call('library:downloadFormats'),
    print: call('library:print'),
    trimVideo: call('library:trimVideo'),
    cancelVideo: call('library:cancelVideo'),
  },
  ai: {
    getStatus: call('ai:getStatus'),
    conversationsList: call('ai:conversationsList'),
    conversationCreate: call('ai:conversationCreate'),
    conversationMessages: call('ai:conversationMessages'),
    conversationRename: call('ai:conversationRename'),
    conversationDelete: call('ai:conversationDelete'),
    chatStart: call('ai:chatStart'),
    chatStop: call('ai:chatStop'),
    modelsList: call('ai:modelsList'),
    modelsPull: call('ai:modelsPull'),
    modelsDelete: call('ai:modelsDelete'),
    artifactsList: call('ai:artifactsList'),
    ltmList: call('ai:ltmList'),
    ltmSave: call('ai:ltmSave'),
    ltmDelete: call('ai:ltmDelete'),
    speechTranscribe: call('ai:speechTranscribe'),
    speechSpeak: call('ai:speechSpeak'),
    speechStop: call('ai:speechStop'),
    visionInspect: call('ai:visionInspect'),
    compactConversation: call('ai:compactConversation'),
    exportData: call('ai:exportData'),
    deleteAllData: call('ai:deleteAllData'),
    workStatus: call('ai:workStatus'),
    workSetFolder: call('ai:workSetFolder'),
    workRunTask: call('ai:workRunTask'),
    workApprove: call('ai:workApprove'),
    workUndo: call('ai:workUndo'),
    workRedo: call('ai:workRedo'),
    workRevertFile: call('ai:workRevertFile'),
    workListFiles: call('ai:workListFiles'),
    workReadFile: call('ai:workReadFile'),
    workRunsList: call('ai:workRunsList'),
    workReviewDiff: call('ai:workReviewDiff'),
    workOpenExternal: call('ai:workOpenExternal'),
    workRevertRun: call('ai:workRevertRun'),
    workStopTerminal: call('ai:workStopTerminal'),
    conversationPin: call('ai:conversationPin'),
    captureChat: call('ai:captureChat'),
    localToolsList: call('ai:localToolsList'),
    listChatModels: call('ai:listChatModels'),
    getRamStats: call('ai:getRamStats'),
    conversationSetModel: call('ai:conversationSetModel'),
    page5State: call('ai:page5State'),
    page5Download: call('ai:page5Download'),
    page5CancelDownload: call('ai:page5CancelDownload'),
    page5Remove: call('ai:page5Remove'),
    mcpList: call('ai:mcpList'),
    mcpInstall: call('ai:mcpInstall'),
    mcpSetEnabled: call('ai:mcpSetEnabled'),
    mcpSetFolders: call('ai:mcpSetFolders'),
    mcpDelete: call('ai:mcpDelete'),
    mcpPickFolder: call('ai:mcpPickFolder'),
    toolPickerState: call('ai:toolPickerState'),
    toolPickerSet: call('ai:toolPickerSet'),
    skillsList: call('ai:skillsList'),
    skillsPreview: call('ai:skillsPreview'),
    skillsInstallCatalog: call('ai:skillsInstallCatalog'),
    skillsInstallLocal: call('ai:skillsInstallLocal'),
    skillsPickLocal: call('ai:skillsPickLocal'),
    skillsSetEnabled: call('ai:skillsSetEnabled'),
    skillsDelete: call('ai:skillsDelete'),
    skillPickerState: call('ai:skillPickerState'),
    skillPickerSet: call('ai:skillPickerSet'),
    pluginsList: call('ai:pluginsList'),
    pluginsAdd: call('ai:pluginsAdd'),
    pluginsSetEnabled: call('ai:pluginsSetEnabled'),
    pluginsRetry: call('ai:pluginsRetry'),
    pluginsDelete: call('ai:pluginsDelete'),
    connectorsList: call('ai:connectorsList'),
    connectorsConnect: call('ai:connectorsConnect'),
    connectorsRetry: call('ai:connectorsRetry'),
    connectorsDisconnect: call('ai:connectorsDisconnect'),
  },
  aiBrowser: {
    setBounds: call('aiBrowser:setBounds'),
    hide: call('aiBrowser:hide'),
    stop: call('aiBrowser:stop'),
  },
  rail: {
    syncState: call('rail:syncState'),
    setOpen: call('rail:setOpen'),
    command: call('rail:command'),
  },
  events: {
    onViewState: listen('viewState'),
    onHostChanged: listen('hostChanged'),
    onShortcut: listen('shortcut'),
    onToast: listen('toast'),
    onBanner: listen('banner'),
    onProfileChanged: listen('profileChanged'),
    onAuthState: listen('authState'),
    onAuthSession: listen('authSession'),
    onPaneAuthBlocked: listen('paneAuthBlocked'),
    onPaneFirstTime: listen('paneFirstTime'),
    onAiStream: listen('aiStream'),
    onAiBrowserState: listen('aiBrowserState'),
    onNotificationsUpdated: listen('notificationsUpdated'),
    onAccountsUpdated: listen('accountsUpdated'),
    onWindowFocus: listen('windowFocus'),
    onPlatformIconUpdated: listen('platformIconUpdated'),
    onRailState: listen('railState'),
    onRailCommand: listen('railCommand'),
  },
});
