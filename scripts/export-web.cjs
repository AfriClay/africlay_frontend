const { spawnSync } = require('node:child_process');

function webBuildEnv(source) {
  const env = { ...source };
  // Vercel was configured with the Next.js prefix before this Expo app used Clerk.
  // Expo only embeds EXPO_PUBLIC_* values in the browser bundle.
  if (!env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() && env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim()) {
    env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY = env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  }
  return env;
}

if (require.main === module) {
  const env = webBuildEnv(process.env);
  console.log(env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim()
    ? 'Clerk publishable key detected for Expo web build.'
    : 'No build-time Clerk key; the live AfriClay domain uses its pinned public key.');
  const result = spawnSync(process.execPath, [require.resolve('expo/bin/cli'), 'export', '--platform', 'web', '--clear'], {
    env, stdio: 'inherit',
  });
  if (result.error) {
    console.error(result.error.message);
    process.exitCode = 1;
  } else {
    process.exitCode = result.status ?? 1;
  }
}

module.exports = { webBuildEnv };
