export async function extractApiErrorMessage(
  response: Response,
  fallbackLabel: string,
): Promise<string> {
  try {
    const data = await response.json() as { error?: string }
    if (typeof data.error === 'string' && data.error.trim()) {
      return data.error
    }
  } catch {
    // Fall through to status-based fallback.
  }

  return `${fallbackLabel} (${response.status})`
}
