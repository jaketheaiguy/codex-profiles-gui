const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

function getProfilesStoreDir(homeDir = os.homedir()) {
  return path.join(homeDir, '.codex', 'profiles');
}

async function readJsonIfExists(filePath) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
}

function findProfileByLabel(statusSnapshot, label) {
  if (!statusSnapshot || !Array.isArray(statusSnapshot.profiles)) return null;
  return statusSnapshot.profiles.find((profile) => profile && profile.label === label) || null;
}

function findIndexedProfileByLabel(profilesIndex, label) {
  if (!profilesIndex || typeof profilesIndex !== 'object' || !profilesIndex.profiles || Array.isArray(profilesIndex.profiles)) {
    return null;
  }
  return Object.entries(profilesIndex.profiles)
    .map(([id, profile]) => ({ id, ...profile }))
    .find((profile) => profile && profile.label === label) || null;
}

async function backupSavedProfile({ profilesDir = getProfilesStoreDir(), statusSnapshot, label }) {
  const profilesIndexPath = path.join(profilesDir, 'profiles.json');
  const previousProfile = findProfileByLabel(statusSnapshot, label);
  const profilesIndexContent = await fs.readFile(profilesIndexPath, 'utf8');
  let savedProfileFileContent = null;

  if (previousProfile?.id) {
    const savedProfilePath = path.join(profilesDir, `${previousProfile.id}.json`);
    try {
      savedProfileFileContent = await fs.readFile(savedProfilePath);
    } catch (error) {
      if (!error || error.code !== 'ENOENT') throw error;
    }
  }

  return {
    label,
    profilesDir,
    profilesIndexPath,
    profilesIndexContent,
    previousProfileId: previousProfile?.id || '',
    savedProfileFileContent,
  };
}

async function restoreSavedProfile(backup) {
  if (!backup) return;
  const currentIndex = await readJsonIfExists(backup.profilesIndexPath);
  const currentProfile = findIndexedProfileByLabel(currentIndex, backup.label);

  if (currentProfile?.id) {
    const currentProfilePath = path.join(backup.profilesDir, `${currentProfile.id}.json`);
    await fs.rm(currentProfilePath, { force: true });
  }

  if (backup.previousProfileId && backup.savedProfileFileContent) {
    const previousProfilePath = path.join(backup.profilesDir, `${backup.previousProfileId}.json`);
    await fs.writeFile(previousProfilePath, backup.savedProfileFileContent);
  }

  await fs.writeFile(backup.profilesIndexPath, backup.profilesIndexContent, 'utf8');
}

module.exports = {
  backupSavedProfile,
  findProfileByLabel,
  findIndexedProfileByLabel,
  getProfilesStoreDir,
  restoreSavedProfile,
};
