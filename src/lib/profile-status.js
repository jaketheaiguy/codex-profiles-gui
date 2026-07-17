function hasProfileId(profile) {
  return Boolean(profile && typeof profile.id === 'string' && profile.id.length > 0);
}

function savedProfileMatch(statusProfile, savedProfiles) {
  if (!statusProfile || !Array.isArray(savedProfiles)) return null;
  if (hasProfileId(statusProfile)) {
    return savedProfiles.find((profile) => profile && profile.id === statusProfile.id) || null;
  }

  if (typeof statusProfile.email !== 'string' || statusProfile.email.length === 0) return null;
  const emailMatches = savedProfiles.filter((profile) => profile && profile.email === statusProfile.email);
  if (typeof statusProfile.plan === 'string') {
    return emailMatches.find((profile) => profile.plan === statusProfile.plan) || emailMatches[0] || null;
  }
  return emailMatches[0] || null;
}

function mergeProfileStatus({ statusProfiles, savedProfiles, hiddenLabel }) {
  const saved = Array.isArray(savedProfiles)
    ? savedProfiles.filter((profile) => hasProfileId(profile) && profile.label !== hiddenLabel)
    : [];
  const resultById = new Map(saved.map((profile) => [profile.id, { ...profile }]));

  for (const statusProfile of Array.isArray(statusProfiles) ? statusProfiles : []) {
    if (!statusProfile || statusProfile.label === hiddenLabel) continue;
    const savedProfile = savedProfileMatch(statusProfile, saved);
    if (!savedProfile) continue;
    resultById.set(savedProfile.id, {
      ...savedProfile,
      ...statusProfile,
      id: savedProfile.id,
      label: savedProfile.label,
    });
  }

  return Array.from(resultById.values());
}

module.exports = {
  hasProfileId,
  mergeProfileStatus,
  savedProfileMatch,
};
