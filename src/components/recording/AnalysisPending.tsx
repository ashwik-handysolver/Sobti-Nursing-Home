import React from 'react';
import { AlertCircle, Loader2, MessageSquare, RefreshCw } from 'lucide-react';
import { Button, Card, muted } from '../ui';

interface AnalysisPendingProps {
  analyzing: boolean; // false: the analysis failed, or a closed tab left it unfinished
  error?: string;
  onRetry?: () => void;
  onOpenTranscript?: () => void;
}

// Stands in for the overview and consultation review while Gemini is analysing the transcript
export const AnalysisPending: React.FC<AnalysisPendingProps> = ({ analyzing, error, onRetry, onOpenTranscript }) => (
  <Card className="p-5 space-y-4">
    <div className="flex items-start gap-3" role="status">
      {analyzing ? (
        <Loader2 className="w-5 h-5 mt-0.5 shrink-0 animate-spin text-blue-600 dark:text-blue-400" />
      ) : (
        <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
      )}
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
          {analyzing ? 'Analysing the consultation…' : 'The analysis did not finish'}
        </p>
        <p className={muted}>
          {analyzing
            ? 'The transcript is ready. The summary, concerns, follow-ups and review appear here in a minute or so.'
            : error || 'The transcript is saved. Run the analysis again to get the summary, concerns and follow-ups.'}
        </p>
      </div>
    </div>

    {analyzing && (
      <div className="space-y-2.5 animate-pulse" aria-hidden="true">
        <div className="h-3 rounded bg-gray-100 dark:bg-gray-700 w-3/4" />
        <div className="h-3 rounded bg-gray-100 dark:bg-gray-700 w-full" />
        <div className="h-3 rounded bg-gray-100 dark:bg-gray-700 w-5/6" />
        <div className="grid grid-cols-3 gap-3 pt-2">
          <div className="h-16 rounded-lg bg-gray-100 dark:bg-gray-700" />
          <div className="h-16 rounded-lg bg-gray-100 dark:bg-gray-700" />
          <div className="h-16 rounded-lg bg-gray-100 dark:bg-gray-700" />
        </div>
      </div>
    )}

    <div className="flex flex-wrap gap-2">
      {!analyzing && onRetry && (
        <Button onClick={onRetry}>
          <RefreshCw className="w-4 h-4" />
          <span>Analyse again</span>
        </Button>
      )}
      {onOpenTranscript && (
        <Button variant="outline" onClick={onOpenTranscript}>
          <MessageSquare className="w-4 h-4" />
          <span>Read the transcript</span>
        </Button>
      )}
    </div>
  </Card>
);
