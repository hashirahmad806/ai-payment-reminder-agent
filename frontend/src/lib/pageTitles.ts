const HOME = 'PayPulse: loan payment reminders your team approves'

const TITLES: Record<string, string> = {
  '/platform': 'How it works',
  '/integrations': 'Integrations',
  '/solutions': 'Customers',
  '/customers': 'Customers',
  '/login': 'Sign in',
  '/onboarding': 'Create workspace',
  '/workspaces': 'Your workspaces',
  '/admin': 'Clients',
  '/app/overview': 'Overview',
  '/app/borrowers': 'Borrowers & loans',
  '/app/borrowers/import': 'Import borrowers',
  '/app/due-queue': 'Due & return queue',
  '/app/reminders': 'Reminders',
  '/app/surveys': 'Surveys',
  '/app/agent': 'AI agent',
  '/app/settings': 'Settings',
}

export function pageTitle(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/') return HOME
  return `${TITLES[path] ?? (path === '/app' ? 'Overview' : 'Page not found')} · PayPulse`
}
