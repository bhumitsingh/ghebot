/** Programs that are never run, whatever the user's settings. Shared so Settings can list them. */
export const BUILTIN_DENIED_PROGRAMS: readonly string[] = ['sudo', 'su', 'doas', 'pkexec', 'mkfs', 'fdisk', 'parted', 'shutdown', 'reboot', 'poweroff', 'halt', 'init'];
