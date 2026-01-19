import type { Meta, StoryObj } from '@storybook/react';
import { useEmotion, ANCHOR_STATES, type AnchorState } from '../index';

const EmotionDemo = () => {
  const { dimensions, visualState, goTo, isTransitioning } = useEmotion({
    initialAnchor: 'idle',
  });

  const anchors = Object.keys(ANCHOR_STATES) as AnchorState[];

  return (
    <div style={{ padding: 20, fontFamily: 'monospace', background: '#111', color: '#fff', minHeight: '100vh' }}>
      <h2>Glyph Emotion System</h2>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <div>
          <h3>Current Dimensions (AVO)</h3>
          <pre style={{ background: '#222', padding: 10, borderRadius: 4 }}>
            {JSON.stringify(dimensions, null, 2)}
          </pre>
          <h3>Transitioning: {isTransitioning ? 'Yes' : 'No'}</h3>
        </div>

        <div>
          <h3>Visual State</h3>
          <pre style={{ background: '#222', padding: 10, borderRadius: 4, fontSize: 11, maxHeight: 300, overflow: 'auto' }}>
            {JSON.stringify(visualState, null, 2)}
          </pre>
        </div>
      </div>

      <h3>Anchor States</h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        {anchors.map((anchor) => (
          <button
            key={anchor}
            onClick={() => goTo(anchor)}
            style={{
              padding: '8px 12px',
              background: '#333',
              border: '1px solid #555',
              borderRadius: 4,
              color: '#fff',
              cursor: 'pointer',
            }}
          >
            {anchor}
          </button>
        ))}
      </div>

      {/* Visual orb preview */}
      <h3>Visual Preview</h3>
      <div
        style={{
          width: 120,
          height: 120,
          borderRadius: '50%',
          background: `hsl(${visualState.coreHue}, ${visualState.coreSaturation * 100}%, 50%)`,
          transform: `scale(${visualState.scaleFactor})`,
          boxShadow: `0 0 ${visualState.emissiveIntensity * 40}px hsl(${visualState.coreHue}, 80%, 60%)`,
          transition: 'all 0.3s ease',
          margin: '20px auto',
        }}
      />
    </div>
  );
};

const meta: Meta = {
  title: 'Emotion/EmotionSystem',
  component: EmotionDemo,
};

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
