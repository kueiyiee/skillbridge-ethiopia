import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import { DashboardMessagingWorkspace } from './DashboardMessagingWorkspace';

test('messaging workspace renders only the selected channel with accessible tab semantics', () => {
  const markup = renderToStaticMarkup(
    <DashboardMessagingWorkspace
      initialChannelId="applications"
      channels={[
        { id: 'direct', label: 'Direct messages', description: 'Private messages', content: <p>Direct inbox content</p> },
        { id: 'applications', label: 'Application conversations', description: 'Recruitment conversations', content: <p>Application inbox content</p> },
      ]}
    />,
  );

  assert.match(markup, /role="tablist"/);
  assert.match(markup, /aria-selected="true"/);
  assert.match(markup, /Application inbox content/);
  assert.doesNotMatch(markup, /Direct inbox content/);
  assert.match(markup, /role="tabpanel"/);
  assert.match(markup, /aria-labelledby=/);
});

test('messaging workspace falls back to the first available channel when no valid initial channel is supplied', () => {
  const markup = renderToStaticMarkup(
    <DashboardMessagingWorkspace
      initialChannelId="missing"
      channels={[
        { id: 'direct', label: 'Direct messages', description: 'Private messages', content: <p>Direct inbox content</p> },
        { id: 'applications', label: 'Application conversations', description: 'Recruitment conversations', content: <p>Application inbox content</p> },
      ]}
    />,
  );

  assert.match(markup, /Direct inbox content/);
  assert.doesNotMatch(markup, /Application inbox content/);
});
