'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, Clock, AlertCircle, User, FileText, ArrowRight } from 'lucide-react';

interface ApprovalStep {
  step: number;
  role: string;
  title: string;
  description: string;
  status: 'pending' | 'approved' | 'rejected' | 'current';
  approver?: string;
  approvedAt?: string;
  notes?: string;
}

interface ApprovalFlowProps {
  documentType: 'chemical-receipt' | 'goods-return' | 'material-return';
  currentStatus: string;
  steps: ApprovalStep[];
  documentNumber?: string;
}

export function ApprovalWorkflowVisualization({ documentType, currentStatus, steps, documentNumber }: ApprovalFlowProps) {
  const getWorkflowSteps = (): ApprovalStep[] => {
    if (documentType === 'chemical-receipt') {
      return [
        {
          step: 1,
          role: 'Store Keeper',
          title: 'Receipt Creation',
          description: 'Initial chemical receipt entry and validation',
          status: 'approved',
          approver: 'System',
          approvedAt: new Date().toLocaleDateString(),
        },
        {
          step: 2,
          role: 'Head Office Inspector',
          title: 'Quality Inspection',
          description: 'Physical inspection and quality assessment of chemicals',
          status: 'current',
        },
        {
          step: 3,
          role: 'Accounts Head',
          title: 'Financial Review',
          description: 'Verify pricing and financial details',
          status: 'pending',
        },
        {
          step: 4,
          role: 'Head Office Executive',
          title: 'Final Approval',
          description: 'Executive authorization and stock confirmation',
          status: 'pending',
        },
      ];
    }

    if (documentType === 'goods-return') {
      return [
        {
          step: 1,
          role: 'Location Manager',
          title: 'Return Initiation',
          description: 'Submit goods return request with reason',
          status: 'approved',
          approver: 'System',
          approvedAt: new Date().toLocaleDateString(),
        },
        {
          step: 2,
          role: 'District Officer',
          title: 'District Review',
          description: 'Review return reason and condition assessment',
          status: 'current',
        },
        {
          step: 3,
          role: 'Regional Store Keeper',
          title: 'Regional Verification',
          description: 'Verify goods condition and documentation',
          status: 'pending',
        },
        {
          step: 4,
          role: 'Accounts Head',
          title: 'Financial Adjustment',
          description: 'Process financial deductions/adjustments',
          status: 'pending',
        },
        {
          step: 5,
          role: 'Head Office Executive',
          title: 'Final Authorization',
          description: 'Approve return and update stock records',
          status: 'pending',
        },
      ];
    }

    // material-return
    return [
      {
        step: 1,
        role: 'Store Keeper',
        title: 'Return Form Creation',
        description: 'Submit material return with items and reasons',
        status: 'approved',
        approver: 'System',
        approvedAt: new Date().toLocaleDateString(),
      },
      {
        step: 2,
        role: 'Location Officer in Charge',
        title: 'Location Approval',
        description: 'Verify items and approve return from location',
        status: 'current',
      },
      {
        step: 3,
        role: 'Regional Store Keeper',
        title: 'Regional Receipt',
        description: 'Receive and verify returned items at regional office',
        status: 'pending',
      },
      {
        step: 4,
        role: 'Accounts Head',
        title: 'Account Reconciliation',
        description: 'Reconcile stock and update financial records',
        status: 'pending',
      },
      {
        step: 5,
        role: 'Head Office Executive',
        title: 'Final Confirmation',
        description: 'Approve return and finalize stock transfer',
        status: 'pending',
      },
    ];
  };

  const workflowSteps = getWorkflowSteps();

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'approved':
        return 'bg-green-100 text-green-800';
      case 'current':
        return 'bg-blue-100 text-blue-800 animate-pulse';
      case 'rejected':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved':
        return <CheckCircle2 className="w-5 h-5 text-green-600" />;
      case 'current':
        return <Clock className="w-5 h-5 text-blue-600 animate-spin" />;
      case 'rejected':
        return <AlertCircle className="w-5 h-5 text-red-600" />;
      default:
        return <Clock className="w-5 h-5 text-gray-400" />;
    }
  };

  return (
    <div className="w-full space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Approval Workflow - {documentType.replace('-', ' ').toUpperCase()}</CardTitle>
              {documentNumber && (
                <CardDescription>Document: {documentNumber}</CardDescription>
              )}
            </div>
            <Badge className={`${getStatusBadgeClass(currentStatus)}`}>
              {currentStatus.toUpperCase()}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-8">
          {/* Timeline */}
          <div className="relative space-y-8">
            {workflowSteps.map((step, index) => (
              <div key={step.step} className="flex gap-4">
                {/* Connector Lines */}
                {index < workflowSteps.length - 1 && (
                  <div className={`absolute left-6 top-12 w-0.5 h-12 ${
                    step.status === 'approved' ? 'bg-green-300' : 'bg-gray-200'
                  }`} />
                )}

                {/* Step Circle */}
                <div className="relative flex flex-col items-center pt-1">
                  <div className={`flex items-center justify-center w-12 h-12 rounded-full border-2 ${
                    step.status === 'approved' 
                      ? 'bg-green-50 border-green-300' 
                      : step.status === 'current'
                      ? 'bg-blue-50 border-blue-400'
                      : 'bg-gray-50 border-gray-300'
                  }`}>
                    {getStatusIcon(step.status)}
                  </div>
                </div>

                {/* Step Content */}
                <div className="flex-1 pb-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-semibold text-sm">{step.title}</h4>
                      <p className="text-xs text-muted-foreground">{step.role}</p>
                      <p className="text-sm mt-1">{step.description}</p>
                    </div>
                    <Badge variant="outline" className={getStatusBadgeClass(step.status)}>
                      {step.status === 'current' && 'Pending'}
                      {step.status === 'approved' && 'Approved'}
                      {step.status === 'pending' && 'Awaiting'}
                      {step.status === 'rejected' && 'Rejected'}
                    </Badge>
                  </div>

                  {step.approver && (
                    <div className="flex items-center gap-2 text-xs mt-2 text-muted-foreground">
                      <User className="w-3 h-3" />
                      <span>{step.approver}</span>
                      {step.approvedAt && <span className="ml-auto">{step.approvedAt}</span>}
                    </div>
                  )}

                  {step.notes && (
                    <div className="bg-blue-50 border border-blue-200 rounded p-2 mt-2 text-xs">
                      {step.notes}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Current Action Section */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 space-y-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-blue-600" />
              <h5 className="font-semibold text-sm">Next Action Required</h5>
            </div>
            <div className="space-y-2 text-sm">
              {documentType === 'chemical-receipt' && (
                <>
                  <p><strong>Who:</strong> Head Office Inspector Team</p>
                  <p><strong>Action:</strong> Perform quality inspection and provide ratings</p>
                  <p><strong>Timeline:</strong> Within 24 hours of receipt</p>
                  <p className="text-xs text-muted-foreground mt-2">
                    Access the Batch Inspection tab to review chemicals and record inspection results.
                  </p>
                </>
              )}
              {documentType === 'goods-return' && (
                <>
                  <p><strong>Who:</strong> District Officer</p>
                  <p><strong>Action:</strong> Review return request and approve/reject</p>
                  <p><strong>Timeline:</strong> Within 48 hours</p>
                  <p className="text-xs text-muted-foreground mt-2">
                    Check the Goods Return section for pending approvals.
                  </p>
                </>
              )}
              {documentType === 'material-return' && (
                <>
                  <p><strong>Who:</strong> Location Officer in Charge</p>
                  <p><strong>Action:</strong> Verify return items and approve transfer</p>
                  <p><strong>Timeline:</strong> Within 24 hours</p>
                  <p className="text-xs text-muted-foreground mt-2">
                    Verify the returned materials match the documentation.
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Key Personnel Table */}
          <div className="border rounded-lg overflow-hidden">
            <div className="bg-gray-50 px-4 py-2 border-b">
              <h5 className="font-semibold text-sm">Key Personnel & Roles</h5>
            </div>
            <div className="space-y-2 p-4 text-sm">
              <div className="flex justify-between">
                <span>Head Office Executive:</span>
                <span className="font-medium">Final Authority</span>
              </div>
              <div className="flex justify-between">
                <span>Accounts Head:</span>
                <span className="font-medium">Financial Review</span>
              </div>
              <div className="flex justify-between">
                <span>Location Officer:</span>
                <span className="font-medium">Initial Approval</span>
              </div>
              <div className="flex justify-between">
                <span>Store Keeper:</span>
                <span className="font-medium">Documentation</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
