"use client";

import { useEffect, useState, useCallback } from "react";
import { api } from "@/lib/api";
import { useToast } from "@/components/ui/Toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { format } from "date-fns";

interface InsightStats {
  totalTickets: number;
  resolvedTickets: number;
  negativeSentimentRate: number;
  repeatedPaymentCount: number;
}

interface TrendPoint { date: string; positive: number; negative: number; neutral: number }
interface TotalsResponse { total: number; open: number; resolved: number; critical: number }
interface RecurringIssue { issue: string; frequency: number; type: string }
interface RootCausePattern {
  issue: string;
  frequency: number;
  type: string;
  hypothesis: { label: string; text: string; source: string };
  recommended_actions: string[];
}

export default function AIInsightsPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<InsightStats | null>(null);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [recurringIssues, setRecurringIssues] = useState<RecurringIssue[]>([]);
  const [rootCause, setRootCause] = useState<RootCausePattern[]>([]);

  const loadInsights = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [totalsData, sentimentTrendData, recurringData] = await Promise.all([
        api.get<TotalsResponse>("/analytics/totals"),
        api.get<TrendPoint[]>("/analytics/sentiment-trend?days=30"),
        api.get<RecurringIssue[]>("/analytics/recurring?limit=5"),
      ]);

      const totalSentiment = sentimentTrendData.reduce((sum, d) => sum + d.positive + d.negative + d.neutral, 0);
      const totalNegative = sentimentTrendData.reduce((sum, d) => sum + d.negative, 0);
      const paymentIssue = recurringData.find((r) => r.issue.toLowerCase().includes("billing") || r.issue.toLowerCase().includes("payment"));

      setStats({
        totalTickets: totalsData.total,
        resolvedTickets: totalsData.resolved,
        negativeSentimentRate: totalSentiment > 0 ? (totalNegative / totalSentiment) * 100 : 0,
        repeatedPaymentCount: paymentIssue ? paymentIssue.frequency : 0,
      });
      setTrends(sentimentTrendData);
      setRecurringIssues(recurringData);

      const rc = await api.get<{ patterns: RootCausePattern[] }>("/analytics/root-cause?limit=5").catch(() => null);
      setRootCause(rc?.patterns ?? []);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to load AI insights";
      setError(msg);
      toast({ title: "Error", description: msg, variant: "danger" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadInsights();
  }, [loadInsights]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Skeleton className="h-48 rounded-lg" />
          <Skeleton className="h-48 rounded-lg" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg bg-danger/10 border border-danger/30 p-4 text-danger" role="alert">{error}</div>
        <Button variant="outline" onClick={() => void loadInsights()}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">AI Insights</h1>
        <p className="text-muted-foreground mt-1">Patterns detected in your tickets — separate from AI hypotheses (see Root Cause below).</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle>Summary</CardTitle></CardHeader>
          <CardContent>
            {stats ? (
              <div className="grid grid-cols-2 gap-4">
                <div><p className="text-sm text-muted-foreground">Total Tickets</p><p className="font-medium">{stats.totalTickets.toLocaleString()}</p></div>
                <div><p className="text-sm text-muted-foreground">Resolved Tickets</p><p className="font-medium">{stats.resolvedTickets.toLocaleString()}</p></div>
                <div><p className="text-sm text-muted-foreground">Negative Sentiment Rate</p><p className="font-medium">{stats.negativeSentimentRate.toFixed(1)}%</p></div>
                <div><p className="text-sm text-muted-foreground">Repeated Payment Failures</p><p className="font-medium">{stats.repeatedPaymentCount.toLocaleString()}</p></div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No data available yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Sentiment Trends (30 days)</CardTitle></CardHeader>
          <CardContent>
            {trends.length > 0 ? (
              <div className="space-y-2">
                {trends.map((trend) => (
                  <div key={trend.date} className="flex items-center justify-between gap-3">
                    <span className="text-sm text-muted-foreground">{format(new Date(trend.date), "MMM dd, yyyy")}</span>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="success">Positive {trend.positive}</Badge>
                      <Badge variant="danger">Negative {trend.negative}</Badge>
                      <Badge variant="outline">Neutral {trend.neutral}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No sentiment data yet — classify some tickets to see trends here.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Recurring Issues (observed patterns)</CardTitle></CardHeader>
        <CardContent>
          {recurringIssues.length > 0 ? (
            <ul className="space-y-3">
              {recurringIssues.map((issue, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
                  <div>
                    <p className="font-medium text-foreground capitalize">{issue.issue}</p>
                    <p className="text-xs text-muted-foreground">{issue.type} · detected from ticket classifications</p>
                  </div>
                  <Badge variant="secondary">{issue.frequency} tickets</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No recurring patterns detected yet. They appear once similar tickets are classified.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Root Cause analysis</CardTitle></CardHeader>
        <CardContent>
          {rootCause.length > 0 ? (
            <ul className="space-y-4">
              {rootCause.map((p, i) => (
                <li key={i} className="rounded-lg border border-border p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-foreground capitalize">{p.issue}</p>
                    <Badge variant="secondary">{p.frequency} tickets · observed pattern</Badge>
                  </div>
                  <p className="text-sm text-foreground">
                    <Badge variant="outline" className="mr-2">AI hypothesis · {p.hypothesis.source}</Badge>
                    {p.hypothesis.text}
                  </p>
                  {p.recommended_actions.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-foreground mb-1">Recommended actions</p>
                      <ul className="list-disc list-inside text-sm text-muted-foreground space-y-1">
                        {p.recommended_actions.map((a, j) => <li key={j}>{a}</li>)}
                      </ul>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No root-cause hypotheses yet — patterns above need classified tickets first.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
