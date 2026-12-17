import { error, redirect, fail } from '@sveltejs/kit';
import type { PageServerLoad, Actions } from './$types';
import { generateForestTrees } from '$lib/utils/forestGenerator';
import { hourInTimezone, weekdayIndexInTimezone } from '$lib/server/timezone';

const MAX_REWARD_SESSIONS = 1000;
const MAX_REWARD_FEEDBACK = 500;
const MAX_REWARD_ACHIEVEMENTS = 200;
const MAX_UNNOTIFIED_ACHIEVEMENTS = 100;

function validTaskTiming(task: any): { estimated: number; actual: number; startTime: Date } | null {
    const estimated = Number(task?.estimated_minutes);
    const startTime = new Date(task?.start_time);
    const endTime = new Date(task?.end_time);
    const actual = Math.round((endTime.getTime() - startTime.getTime()) / 60000);

    if (!Number.isFinite(estimated) || estimated <= 0) return null;
    if (!Number.isFinite(startTime.getTime()) || !Number.isFinite(endTime.getTime()) || actual < 0) return null;
    return { estimated, actual, startTime };
}

export const load: PageServerLoad = async ({ locals: { getAuthenticatedSupabase, getUser } }) => {
    try {
        const user = await getUser();
        if (!user) {
            throw redirect(303, '/login?next=/rewards');
        }

        const userId = user.id;
        const supabase = await getAuthenticatedSupabase();

        // Run all independent queries in parallel
        const [profileResult, sessionsResult, feedbackResult, achievementsResult] = await Promise.all([
            // Fetch profile
            supabase.from('profiles').select('total_stones, current_streak, longest_streak, forest_health, timezone').eq('id', userId).single(),
            // Fetch sessions with tasks
            supabase
                .from('amber_sessions')
                .select(`
                    id,
                    display_title,
                    status,
                    created_at,
                    amber_tasks (
                        estimated_minutes,
                        start_time,
                        end_time
                    )
                `)
                .eq('user_id', userId)
                .order('created_at', { ascending: false })
                .limit(MAX_REWARD_SESSIONS),
            // Fetch task feedback
            supabase
                .from('amber_task_feedback')
                .select('rating, comments, created_at')
                .eq('user_id', userId)
                .order('created_at', { ascending: false })
                .limit(MAX_REWARD_FEEDBACK),
            // Fetch achievements
            supabase
                .from('user_achievements')
                .select('achievement_id, unlocked_at, notified')
                .eq('user_id', userId)
                .order('unlocked_at', { ascending: false })
                .limit(MAX_REWARD_ACHIEVEMENTS)
        ]);

	        const { data: profile, error: profileError } = profileResult;
	        if (profileError) {
	            console.error('[Forest Load] Profile fetch error');
	            throw error(500, 'Profile fetch failed');
	        }
        if (!profile) {
            console.error('[Forest Load] Profile is null');
            throw error(404, 'User profile not found');
        }

        const { data: rawSessions } = sessionsResult;
        const { data: feedback } = feedbackResult;
        const { data: userAchievements } = achievementsResult;
        const timeZone = typeof profile.timezone === 'string' ? profile.timezone : 'UTC';

        const sessions = (rawSessions || []).map((s: any) => {
            const focusMinutes = (s.amber_tasks || []).reduce((acc: number, t: any) => acc + (t.estimated_minutes || 0), 0);
            return {
                ...s,
                focusMinutes
            };
        });

    // Analytics: session status breakdown
    const statusCounts = { completed: 0, scheduled: 0, canceled: 0, draft: 0, failed: 0 };
    sessions.forEach((s: any) => {
        if (s.status in statusCounts) {
            statusCounts[s.status as keyof typeof statusCounts]++;
        }
    });

    // Analytics: focus minutes by day of week (0=Mon ... 6=Sun)
    const minutesByDay = Array(7).fill(0);
    sessions.forEach((s: any) => {
        if (s.status === 'completed' || s.status === 'scheduled') {
            const day = (weekdayIndexInTimezone(new Date(s.created_at), timeZone) + 6) % 7;
            minutesByDay[day] += s.focusMinutes;
        }
    });

    // Analytics: total focused time + longest session
    const totalFocusMinutes = sessions.reduce((acc: number, s: any) => acc + s.focusMinutes, 0);
    const longestSession = sessions.reduce((max: number, s: any) => s.focusMinutes > max ? s.focusMinutes : max, 0);

    // Insights: Calculate execution metrics from already-loaded sessions
    const completedSessions = sessions.filter((s: any) => s.status === 'completed');
    let totalEstimated = 0;
    let totalActual = 0;
    let validTaskCount = 0;
    const hourCounts: Record<number, number> = {};

    // Use tasks already loaded from the sessions join
    for (const session of completedSessions) {
        for (const task of (session.amber_tasks || [])) {
            const timing = validTaskTiming(task);
            if (timing) {
                const { estimated, actual, startTime } = timing;

                totalEstimated += estimated;
                totalActual += actual;
                validTaskCount++;

                const hour = hourInTimezone(startTime, timeZone);
                hourCounts[hour] = (hourCounts[hour] || 0) + 1;
            }
        }
    }

    // Calculate estimates accuracy
    let estimateAccuracy = 'Not enough data';
    if (validTaskCount > 0) {
        const accuracy = Math.round((totalActual / totalEstimated) * 100);
        if (accuracy > 110) {
            estimateAccuracy = `Tasks take ${accuracy - 100}% longer than estimated`;
        } else if (accuracy > 95) {
            estimateAccuracy = 'Estimates are spot on';
        } else if (accuracy > 80) {
            estimateAccuracy = `Tasks finish ${100 - accuracy}% faster than expected`;
        } else {
            estimateAccuracy = `Tasks finish ${100 - accuracy}% faster than expected`;
        }
    }

    // Find most active hour
    const mostActiveHour = Object.entries(hourCounts).length > 0
        ? parseInt(Object.entries(hourCounts).sort((a, b) => b[1] - a[1])[0][0])
        : null;

    // Recent estimation trend (use already-loaded tasks)
    const recentSessions = completedSessions.slice(0, 5);
    let recentEstimateVariance = 0;
    let recentValidTaskCount = 0;
    if (recentSessions.length > 0) {
        let recentEstimated = 0;
        let recentActual = 0;

        for (const session of recentSessions) {
            for (const task of (session.amber_tasks || [])) {
                const timing = validTaskTiming(task);
                if (timing) {
                    recentEstimated += timing.estimated;
                    recentActual += timing.actual;
                    recentValidTaskCount++;
                }
            }
        }
        if (recentValidTaskCount > 0) {
            recentEstimateVariance = Math.round((recentActual / recentEstimated) * 100);
        }
    }

    const estimationTrend = recentValidTaskCount > 0
        ? `Recent tasks ${recentEstimateVariance > 110 ? 'take' : 'finish'} ${Math.abs(recentEstimateVariance - 100)}% ${recentEstimateVariance > 110 ? 'longer' : 'faster'}`
        : 'Not enough data';

    // Generate actual forest trees from sessions (synced with iOS app)
    const forestTrees = generateForestTrees(sessions, profile.forest_health || 100);

    // Taste Profile: Process feedback for emotional landscape (already fetched)
    const feelingCounts: Record<string, number> = {};
    const enjoyedThings: { text: string; date: string }[] = [];

    for (const fb of (feedback || [])) {
        const comments = fb.comments || '';
        const feelingMatch = comments.match(/feeling:(\S+)/);
        if (feelingMatch) {
            feelingCounts[feelingMatch[1]] = (feelingCounts[feelingMatch[1]] || 0) + 1;
        }
        const enjoyedMatch = comments.match(/enjoyed:(.+)/);
        if (enjoyedMatch) {
            enjoyedThings.push({
                text: enjoyedMatch[1].trim(),
                date: new Date(fb.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
            });
        }
    }

    const insights = {
        totalCompleted: completedSessions.length,
        averageCompletionTime: Math.round(totalActual / Math.max(validTaskCount, 1)),
        estimateAccuracy,
        mostActiveHour,
        estimationTrend,
        feelingCounts,
        enjoyedThings: enjoyedThings.slice(0, 5),
        hasInsights: completedSessions.length > 0
    };

    // Mark unnotified achievements as notified (toast fires once per page load)
    const unnotified = (userAchievements || [])
        .filter((a: any) => !a.notified)
        .map((a: any) => a.achievement_id)
        .slice(0, MAX_UNNOTIFIED_ACHIEVEMENTS);
    if (unnotified.length > 0) {
        await supabase
            .from('user_achievements')
            .update({ notified: true })
            .eq('user_id', userId)
            .in('achievement_id', unnotified);
    }

        return {
            profile,
            sessions: sessions || [],
            forestTrees,
            statusCounts,
            minutesByDay,
            totalFocusMinutes,
            longestSession,
            insights,
            userAchievements: userAchievements || [],
            newlyNotifiedAchievements: unnotified
        };
    } catch (err: any) {
        // Re-throw SvelteKit redirects and HTTP errors - they must not be swallowed
        if (err?.status && err?.location) throw err; // redirect()
        if (err?.status && err?.body) throw err;     // error()
	        console.error('[Forest Load Error]');
	        throw error(500, 'Failed to load forest page. Please try again.');
    }
};

// Fossil Rewards are threshold-based, so there is no manual "purchase" action required here.
