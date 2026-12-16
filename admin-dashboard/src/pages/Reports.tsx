import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { api } from '../api/client'
import type { CollectionHistory, DriverPerformance, EmergencyStats, ForecastModelInfo, ModelInfo } from '../api/types'
import { SyntheticNote } from '../components/Suggestions'
import { Badge, Button, Card, ErrorBox, inputCls, Loading, PageHeader, StatCard, statusTone, Table, td } from '../components/ui'
import { fmtDateTime, label } from '../lib/format'

const PIE = ['#dc2626', '#f59e0b', '#8b5cf6', '#64748b']

export default function Reports() {
  const qc = useQueryClient()
  const [days, setDays] = useState(14)
  const history = useQuery({ queryKey: ['history', days], queryFn: async () => (await api.get<CollectionHistory>(`/reports/collection-history?days=${days}`)).data })
  const perf = useQuery({ queryKey: ['performance'], queryFn: async () => (await api.get<DriverPerformance[]>('/reports/driver-performance')).data })
  const emerg = useQuery({ queryKey: ['emergency-stats'], queryFn: async () => (await api.get<EmergencyStats>('/reports/emergency-stats')).data })
  const model = useQuery({ queryKey: ['model'], queryFn: async () => (await api.get<ModelInfo>('/allocation/model')).data })
  const retrain = useMutation({ mutationFn: () => api.post('/allocation/model/retrain'), onSuccess: () => qc.invalidateQueries({ queryKey: ['model'] }) })

  const totals = history.data?.days.reduce((a, d) => ({ created: a.created + d.created, completed: a.completed + d.completed }), { created: 0, completed: 0 })
  const typeData = Object.entries(emerg.data?.by_type ?? {}).map(([k, v]) => ({ name: label(k), value: v })).filter((d) => d.value > 0)

  return (
    <>
      <PageHeader title="Reports & analytics" />

      <Card title="Collection history" actions={
        <select className={`${inputCls} w-32`} value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>Last 7 days</option><option value={14}>Last 14 days</option><option value={30}>Last 30 days</option>
        </select>}>
        {history.isLoading ? <Loading /> : history.error ? <ErrorBox error={history.error} /> : (
          <>
            <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
              <StatCard label="Tasks created" value={totals?.created ?? 0} tone="yellow" />
              <StatCard label="Collections done" value={totals?.completed ?? 0} tone="green" />
            </div>
            <div className="h-72">
              <ResponsiveContainer>
                <BarChart data={history.data!.days}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} fontSize={11} />
                  <YAxis allowDecimals={false} fontSize={11} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="created" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="completed" fill="#10b981" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="cancelled" fill="#94a3b8" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Driver performance" className="xl:col-span-2">
          {perf.isLoading ? <Loading /> : perf.error ? <ErrorBox error={perf.error} /> : (
            <>
              <div className="h-56">
                <ResponsiveContainer>
                  <BarChart data={perf.data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis allowDecimals={false} fontSize={11} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="completed" fill="#10b981" />
                    <Bar dataKey="open" fill="#0ea5e9" />
                    <Bar dataKey="reassigned_away" name="reassigned away" fill="#f59e0b" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <Table head={['Driver', 'Availability', 'Completed', 'Open', 'Cancelled', 'Reassigned away', 'Emergencies', 'Completion', 'Avg time']}>
                {perf.data!.map((p) => (
                  <tr key={p.driver_id}>
                    <td className={`${td} font-medium`}>{p.name} <span className="text-xs text-slate-400">{p.code}</span></td>
                    <td className={td}><Badge tone={statusTone[p.availability]}>{p.availability}</Badge></td>
                    <td className={td}>{p.completed}</td>
                    <td className={td}>{p.open}</td>
                    <td className={td}>{p.cancelled}</td>
                    <td className={td}>{p.reassigned_away}</td>
                    <td className={td}>{p.emergencies}</td>
                    <td className={td}>{(p.completion_rate * 100).toFixed(0)}%</td>
                    <td className={td}>{p.avg_completion_minutes != null ? `${p.avg_completion_minutes} min` : '-'}</td>
                  </tr>
                ))}
              </Table>
            </>
          )}
        </Card>
        <Card title="Emergency statistics">
          {emerg.isLoading ? <Loading /> : emerg.error ? <ErrorBox error={emerg.error} /> : (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div><div className="text-2xl font-bold">{emerg.data!.total}</div><div className="text-xs text-slate-500">Total</div></div>
                <div><div className="text-2xl font-bold text-red-600">{emerg.data!.open}</div><div className="text-xs text-slate-500">Open</div></div>
                <div><div className="text-2xl font-bold text-emerald-600">{emerg.data!.resolved}</div><div className="text-xs text-slate-500">Resolved</div></div>
              </div>
              <div className="h-56">
                {typeData.length === 0 ? <div className="pt-16 text-center text-sm text-slate-400">No emergencies yet.</div> : (
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={typeData} dataKey="value" nameKey="name" outerRadius={75}>
                        {typeData.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </>
          )}
        </Card>
      </div>

      <Card className="mt-6" title="Driver allocation model (Random Forest)"
        actions={<Button variant="secondary" onClick={() => retrain.mutate()} disabled={retrain.isPending}>{retrain.isPending ? 'Retraining...' : 'Regenerate data & retrain'}</Button>}>
        <ErrorBox error={retrain.error} />
        {model.isLoading ? <Loading /> : model.error ? <ErrorBox error={model.error} /> : (
          <div className="space-y-4">
            <SyntheticNote text={model.data!.note} />
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <StatCard label="Accuracy" value={model.data!.accuracy.toFixed(3)} tone="blue" />
              <StatCard label="Precision" value={model.data!.precision.toFixed(3)} tone="blue" />
              <StatCard label="Recall" value={model.data!.recall.toFixed(3)} tone="blue" />
              <StatCard label="F1 score" value={model.data!.f1.toFixed(3)} tone="blue" />
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <h4 className="mb-2 text-sm font-semibold text-slate-700">Confusion matrix (test set, {model.data!.test_rows} rows)</h4>
                <table className="text-center text-sm">
                  <thead><tr><th /><th className="px-4 py-1 text-xs text-slate-500">Pred. not suitable</th><th className="px-4 py-1 text-xs text-slate-500">Pred. suitable</th></tr></thead>
                  <tbody>
                    {model.data!.confusion_matrix.map((row, i) => (
                      <tr key={i}>
                        <th className="pr-3 text-right text-xs text-slate-500">{i === 0 ? 'Actual not suitable' : 'Actual suitable'}</th>
                        {row.map((v, j) => <td key={j} className={`px-6 py-3 font-semibold ${i === j ? 'bg-emerald-100 text-emerald-900' : 'bg-red-50 text-red-800'}`}>{v}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 text-xs text-slate-500">Trained on {model.data!.train_rows} synthetic rows · {fmtDateTime(model.data!.trained_at)}</p>
              </div>
              <div>
                <h4 className="mb-2 text-sm font-semibold text-slate-700">Feature importance</h4>
                <div className="h-64">
                  <ResponsiveContainer>
                    <BarChart layout="vertical" margin={{ left: 40 }}
                      data={Object.entries(model.data!.feature_importance).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ name: label(k), value: v }))}>
                      <XAxis type="number" fontSize={11} />
                      <YAxis type="category" dataKey="name" width={140} fontSize={11} />
                      <Tooltip />
                      <Bar dataKey="value" fill="#0ea5e9" radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </Card>

      <ForecastModelCard />
    </>
  )
}

/** Second ML model: predicts hours until a bin is 80% full, trained on synthetic smart-bin sensor data. */
function ForecastModelCard() {
  const qc = useQueryClient()
  const m = useQuery({ queryKey: ['forecast-model'], queryFn: async () => (await api.get<ForecastModelInfo>('/fill-levels/forecast/model')).data })
  const retrain = useMutation({
    mutationFn: () => api.post('/fill-levels/forecast/model/retrain'),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['forecast-model'] }); qc.invalidateQueries({ queryKey: ['dustbins'] }) },
  })
  const d = m.data
  return (
    <Card className="mt-6" title="Fill-level forecast model (Random Forest regressor, sensor data)"
      actions={<Button variant="secondary" onClick={() => retrain.mutate()} disabled={retrain.isPending}>{retrain.isPending ? 'Retraining (up to a minute)...' : 'Regenerate data & retrain'}</Button>}>
      <ErrorBox error={retrain.error} />
      {m.isLoading ? <Loading /> : m.error ? <ErrorBox error={m.error} /> : d && (
        <div className="space-y-4">
          <SyntheticNote text={d.note} />
          <p className="text-sm text-slate-600">
            Predicts the <strong>{d.target}</strong> from ultrasonic fill level, fill speed, time of day, area type, bin size,
            temperature and gas readings. Dataset: {d.raw_readings.toLocaleString()} raw sensor readings ({d.bins} bins × {d.days} days, hourly,
            {' '}{d.sensor_errors} faulty readings removed) → {d.dataset_rows.toLocaleString()} labelled rows. Split {d.split}.
          </p>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <StatCard label="Mean abs. error" value={`${d.mae_hours.toFixed(1)} h`} tone="blue" />
            <StatCard label="Simple rule error" value={`${d.baseline_mae_hours.toFixed(1)} h`} hint="(80 - fill) / avg speed" tone="gray" />
            <StatCard label="R²" value={d.r2.toFixed(3)} tone="blue" />
            <StatCard label="'Full within 6 h' precision" value={`${(d.full_within_6h_precision * 100).toFixed(0)}%`} tone="green" />
            <StatCard label="'Full within 6 h' recall" value={`${(d.full_within_6h_recall * 100).toFixed(0)}%`} tone="green" />
          </div>
          <div>
            <h4 className="mb-2 text-sm font-semibold text-slate-700">Feature importance</h4>
            <div className="h-72">
              <ResponsiveContainer>
                <BarChart layout="vertical" margin={{ left: 40 }}
                  data={Object.entries(d.feature_importance).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ name: label(k), value: v }))}>
                  <XAxis type="number" fontSize={11} />
                  <YAxis type="category" dataKey="name" width={150} fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#10b981" radius={[0, 3, 3, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <p className="text-xs text-slate-500">Test set: {d.test_rows.toLocaleString()} rows · trained {fmtDateTime(d.trained_at)} · datasets in backend/ml/data/</p>
        </div>
      )}
    </Card>
  )
}
