// Batches: students who take a course together. The classes themselves are in Sessions.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { UsersRound } from 'lucide-react'
import { useStore } from '../data/store'
import { PageHeader } from '../components/ui'
import { BatchDetails, BatchList } from '../components/Batches'
import { CompBatchDetails } from '../components/CompBatch'
import { useOpenParam } from '../components/useOpenParam'

export default function Batches() {
  const { batches, can, sees } = useStore()
  const navigate = useNavigate()
  const [id, open] = useOpenParam('batch') // ?batch=id, or ?batch=new
  const [adding, setAdding] = useState('') // a batch made just now opens with Add students
  const batch = batches.find((b) => b.id === id)
  return (
    <>
      <PageHeader title="Batches" subtitle={sees('classes') ? 'Students who have class together: one course or competition, the same trainers, days and time.' : 'The groups you teach, and who is in each one.'}
        action={(can('classes') || can('competitions')) && <button className="btn-primary" onClick={() => open('new')}><UsersRound size={16} /> New batch</button>} />
      <BatchList onOpen={open} />
      {batch?.competitionId ? <CompBatchDetails key={id + adding} batch={batch} start={adding === id ? 'add' : ''} onClose={() => { setAdding(''); open('') }} onOpenPractice={(p) => navigate(`/sessions?practice=${p}`)} />
        : (batch || id === 'new') && <BatchDetails key={id + adding} batch={batch} start={adding === id ? 'add' : ''} onClose={() => { setAdding(''); open('') }} onOpen={(b) => { setAdding(b); open(b) }} onOpenClass={(k) => navigate(`/sessions?class=${k}`)} />}
    </>
  )
}
