function durationSeconds(session) {
  const end = session.completedAt ? new Date(session.completedAt).getTime() : new Date(session.updatedAt).getTime();
  const start = new Date(session.createdAt).getTime();
  return Math.max(0, (end - start) / 1000);
}

export function summarizeSessions(sessions) {
  const total = sessions.length;
  if (total === 0) {
    return {
      totalRuns: 0,
      completedRuns: 0,
      completionRate: 0,
      errorRate: 0,
      stepAccuracy: 0,
      averageDurationSeconds: 0,
      averagePrompts: 0
    };
  }

  const completed = sessions.filter((session) => session.status === 'completed');
  const totalSteps = sessions.reduce((sum, session) => sum + session.steps.length, 0);
  const completedSteps = sessions.reduce(
    (sum, session) => sum + session.steps.filter((step) => step.status === 'completed').length,
    0
  );
  const skippedSteps = sessions.reduce((sum, session) => sum + session.metrics.skippedSteps, 0);
  const totalErrors = sessions.reduce((sum, session) => sum + session.metrics.errors, 0);
  const totalPrompts = sessions.reduce((sum, session) => sum + session.metrics.prompts, 0);
  const totalDuration = completed.reduce((sum, session) => sum + durationSeconds(session), 0);

  return {
    totalRuns: total,
    completedRuns: completed.length,
    completionRate: Number(((completed.length / total) * 100).toFixed(1)),
    errorRate: Number(((totalErrors / Math.max(1, completedSteps + skippedSteps)) * 100).toFixed(1)),
    stepAccuracy: Number(((completedSteps / Math.max(1, completedSteps + skippedSteps)) * 100).toFixed(1)),
    averageDurationSeconds: Number((totalDuration / Math.max(1, completed.length)).toFixed(1)),
    averagePrompts: Number((totalPrompts / total).toFixed(1)),
    totalSteps,
    completedSteps,
    skippedSteps,
    totalErrors,
    totalPrompts
  };
}
