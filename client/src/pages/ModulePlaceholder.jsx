import React from 'react';
import { Card, CardBody } from '../components/Card';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { useNavigate } from 'react-router-dom';
import { Lock, ArrowLeft, Clock, CheckCircle2 } from 'lucide-react';

export const ModulePlaceholder = ({
  moduleName,
  targetPhase,
  description,
  features = [],
}) => {
  const navigate = useNavigate();

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <div className="mb-6">
        <Button
          variant="ghost"
          size="sm"
          icon={ArrowLeft}
          onClick={() => navigate('/')}
        >
          Back to Dashboard
        </Button>
      </div>

      <Card className="text-center p-8 border-dashed border-2 border-slate-300 bg-white">
        <CardBody className="flex flex-col items-center max-w-lg mx-auto p-0">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 mb-4 shadow-inner">
            <Lock className="w-8 h-8 text-slate-400" />
          </div>

          <div className="flex items-center gap-2 mb-2">
            <Badge variant="info" size="md">
              {targetPhase}
            </Badge>
            <Badge variant="pending" size="md" dot>
              Module Locked
            </Badge>
          </div>

          <h2 className="text-2xl font-bold text-slate-900 mb-2">
            {moduleName}
          </h2>

          <p className="text-sm text-slate-600 mb-6 leading-relaxed">
            {description || 'This module is scheduled for implementation in a future phase according to the seven-phase development plan.'}
          </p>

          <div className="w-full bg-slate-50 rounded-xl p-5 border border-slate-200 text-left mb-6">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 uppercase tracking-wider mb-3">
              <Clock className="w-4 h-4 text-slate-500" />
              Planned Deliverables for this Module
            </div>
            <ul className="space-y-2 text-xs text-slate-600">
              {features.map((feature, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="text-xs text-slate-500 bg-blue-50 border border-blue-100 rounded-lg p-3 w-full">
            Currently running <strong>Phase 1: Project Setup and Dashboard</strong>. Complete Phase 1 and receive approval before starting Phase 2.
          </div>
        </CardBody>
      </Card>
    </div>
  );
};

export default ModulePlaceholder;
