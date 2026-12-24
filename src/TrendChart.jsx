import { ResponsiveContainer, LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, ReferenceLine } from 'recharts'

const TICK = { fill: 'var(--color-chalk-dim)', fontSize: 11 }

// The app's one line chart: `data` is [{ date, value }], colored through the
// theme's CSS variables so it follows light/dark live. The Y axis is
// fitted to the data, not started at zero. `minimal` is the glanceable form:
// a plain line with the latest point marked and only the end dates labelled.
function TrendChart({ data, formatTooltip, referenceValue, minimal = false, className }) {
  const lastIndex = data.length - 1
  const values = data.map((point) => point.value)
  const [low, high] = [Math.min(...values), Math.max(...values)]
  // Fitted to the data; a flat line gets a little room so it isn't on the axis.
  const minimalTicks = low === high ? [low - 1, low, low + 1] : [low, Math.round((low + high) * 5) / 10, high]
  return (
    <div className={className}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="date" tick={TICK} tickLine={false} axisLine={{ stroke: 'var(--color-line)' }} ticks={minimal ? [data[0].date, data[lastIndex].date] : undefined} />
          <YAxis domain={minimal ? [minimalTicks[0], minimalTicks[2]] : ['auto', 'auto']} tick={TICK} tickLine={false} axisLine={false} width={40} ticks={minimal ? minimalTicks : undefined} />
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--color-surface-2)',
              border: 'none',
              borderRadius: 12,
              boxShadow: '0 10px 30px var(--shadow-tint)',
              color: 'var(--color-chalk)',
              fontSize: 13,
            }}
            labelStyle={{ color: 'var(--color-chalk-dim)' }}
            formatter={formatTooltip}
          />
          {referenceValue && (
            <ReferenceLine
              y={referenceValue}
              ifOverflow="extendDomain"
              stroke="var(--color-chalk-dim)"
              strokeDasharray="4 4"
              label={{
                value: 'Target',
                position: 'insideTopLeft',
                fill: 'var(--color-chalk-dim)',
                fontSize: 11,
              }}
            />
          )}
          <Line
            type="monotone"
            dataKey="value"
            stroke="var(--color-blue-500)"
            strokeWidth={2}
            dot={
              minimal
                ? ({ key, cx, cy, index }) =>
                    index === lastIndex ? <circle key={key} cx={cx} cy={cy} r={4.5} fill="var(--color-blue-500)" /> : <g key={key} />
                : { r: 3, fill: 'var(--color-blue-500)' }
            }
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export default TrendChart
