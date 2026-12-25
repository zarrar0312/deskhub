// Local AI tool definitions (P9 §9.1): kind='local', requiresAccount=false, containerId='local-ai'.
// Listed in Toolbox & Tool Explorer 'This computer' folder; never listed in Account Picker / Manage Accounts.

'use strict';

const LOCAL_TOOL_ENTRIES = Object.freeze([
  {
    id: 'local-ai-chat',
    name: 'Local Chat',
    monogram: 'L',
    kind: 'local',
    requiresAccount: false,
    containerId: 'local-ai',
    folderId: 'this-computer',
    folderName: 'This computer',
    mode: 'chat',
    description: 'Private on-device AI chat powered by local Ollama.',
  },
  {
    id: 'local-ai-work',
    name: 'Local Work',
    monogram: 'W',
    kind: 'local',
    requiresAccount: false,
    containerId: 'local-ai',
    folderId: 'this-computer',
    folderName: 'This computer',
    mode: 'work',
    description: 'Local coding & project workspace with folder guard and checkpoints.',
  },
  {
    id: 'local-ai-models',
    name: 'Models',
    monogram: 'M',
    kind: 'local',
    requiresAccount: false,
    containerId: 'local-ai',
    folderId: 'this-computer',
    folderName: 'This computer',
    mode: 'models',
    description: 'Manage local AI models, memory budget, and storage location.',
  },
]);

const THIS_COMPUTER_FOLDER = Object.freeze({
  id: 'this-computer',
  displayName: 'This computer',
  kind: 'local',
  protected: true,
  canDelete: false,
  canRename: false,
  containerId: 'local-ai',
});

function isLocalToolId(id) {
  return LOCAL_TOOL_ENTRIES.some((t) => t.id === id);
}

module.exports = {
  LOCAL_TOOL_ENTRIES,
  THIS_COMPUTER_FOLDER,
  isLocalToolId,
};
