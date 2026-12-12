import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import type { ActiveTab } from '../layout/AppLayout';
import type { User } from '../../types/api';
import { RealtimeSyncContext, emptyBadges, emptyCounts } from '../../context/realtimeSyncStore';
import { UiFeedbackProvider } from '../../context/UiFeedbackContext';
import { notifyUrlChange } from '../../lib/urlState';
import { finishTour, onboardingPath } from './startTour';
import { createTrainingAdapter } from './trainingApi';
import { installTrainingAdapter } from './trainingTransport';
import { trainingSteps, visibleTarget, type TrainingStep } from './trainingSteps';

type ShellProps = { tab: ActiveTab; onSelectTab: (tab: ActiveTab) => void; onExit: () => void };
type Props = { user: User; children: (props: ShellProps) => ReactNode };
const initialTab = (user: User): ActiveTab => user.peran === 'Administrator' ? 'users' : 'beranda';
const pause = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));

async function awaitTarget(step:TrainingStep, cancelled:()=>boolean):Promise<HTMLElement|null> {
  if (!step.targets) return null;
  const deadline = performance.now() + 9000;
  let last:HTMLElement|null=null, stable=0;
  while (!cancelled() && performance.now()<deadline) {
    const el=visibleTarget(step.targets,Boolean(step.click));
    // Wait for the actual page/modal/option rather than skipping the lesson.
    stable = el && el===last ? stable+1 : 0;
    last=el;
    if(el && stable>=4) return el;
    await pause(90);
  }
  return null;
}

function TrainingSession({user,children,replayTo,restart}:{user:User;children:Props['children'];replayTo:number;restart:(index:number)=>void}) {
  const [client] = useState(()=>new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false,refetchOnReconnect:false,staleTime:30_000},mutations:{retry:false}}}));
  const [adapter]=useState(()=>createTrainingAdapter(user));
  const [ready,setReady]=useState(false);
  const [tab,setTab]=useState<ActiveTab>(()=>initialTab(user));
  const [index,setIndex]=useState(0);
  const [replaying,setReplaying]=useState(replayTo>0);
  const [replayError,setReplayError]=useState(false);
  const [retry,setRetry]=useState(0);
  const steps=trainingSteps[user.peran];
  const step=steps[index];
  const exit=()=>finishTour(user);
  useLayoutEffect(()=>{
    const dispose=installTrainingAdapter(adapter);
    setReady(true);
    return ()=>{void client.cancelQueries(); client.clear(); dispose();};
  },[adapter,client]);

  // "Kembali" restores the previous UI state by replaying only the already-defined
  // navigation/open/close actions in a new in-memory training session. No live writes.
  useEffect(()=>{
    if(!ready || replayTo===0) return;
    let cancelled=false;
    void (async()=>{
      for(let i=0;i<replayTo;i++){
        const prior=steps[i];
        if(!prior.click)continue;
        const target=await awaitTarget(prior,()=>cancelled);
        if(cancelled)return;
        if(!target){setReplayError(true);return;}
        target.click();
        await pause(260);
      }
      if(!cancelled){setIndex(replayTo);setReplaying(false);}
    })();
    return ()=>{cancelled=true;};
  },[ready,replayTo,steps]);

  useEffect(()=>{
    if(!ready||replaying)return;
    let disposed=false;
    let advancing=false;
    let timer=0;
    let detach: (()=>void)|undefined;
    let tour:ReturnType<typeof driver>|undefined;
    const next=()=>{
      if(disposed||advancing)return;
      advancing=true;
      if(index===steps.length-1){finishTour(user);return;}
      // Let the original React event finish, including URL and state changes.
      timer=window.setTimeout(()=>{if(!disposed)setIndex(i=>i===index?i+1:i);},160);
    };
    const back=()=>{
      if(disposed||index===0)return;
      const previous=steps[index-1];
      if(!previous.click&&(!previous.targets||visibleTarget(previous.targets)))setIndex(index-1);
      else restart(index-1);
    };
    const render=(anchor:HTMLElement|null,missing:boolean)=>{
      if(disposed)return;
      const requiresClick=Boolean(step.click)&&!missing;
      const advanceFromButton=()=>{
        if(disposed||requiresClick)return;
        if(missing){setRetry(x=>x+1);return;}
        next();
      };
      tour=driver({
        animate:true,smoothScroll:true,overlayColor:'#0f172a',overlayOpacity:0.55,
        stagePadding:10,stageRadius:14,popoverClass:'pantera-tour',
        disableActiveInteraction:!step.click,allowClose:true,overlayClickBehavior:'none',allowKeyboardControl:false,
        showButtons:['previous','next','close'],
        disableButtons:[...(index===0?['previous' as const]:[]),...(requiresClick?['next' as const]:[])],
        prevBtnText:'Kembali',nextBtnText:missing?'Coba lagi':index===steps.length-1?'Selesai':'Selanjutnya',
        doneBtnText:missing?'Coba lagi':index===steps.length-1?'Selesai':'Selanjutnya',
        closeBtnLabel:'Tutup panduan',onCloseClick:()=>finishTour(user),
        onNextClick:advanceFromButton,onDoneClick:advanceFromButton,onPrevClick:back,
        onPopoverRender:(popover)=>{
          // Keep Driver.js's own navigation nodes and event handlers intact.
          popover.progress.textContent=`Langkah ${index+1} dari ${steps.length}`;
          popover.progress.style.display='block';popover.footer.style.display='flex';popover.footerButtons.style.display='flex';
          popover.nextButton.textContent=missing?'Coba lagi':index===steps.length-1?'Selesai':'Selanjutnya';
          popover.previousButton.textContent='Kembali';
          popover.nextButton.disabled=requiresClick;
          popover.nextButton.setAttribute('aria-disabled',String(requiresClick));
          popover.previousButton.disabled=index===0;
          popover.previousButton.setAttribute('aria-disabled',String(index===0));
          const skip=document.createElement('button');skip.type='button';skip.className='pantera-tour-skip';
          skip.textContent='Lewati Tutorial';skip.addEventListener('click',()=>{if(!disposed)finishTour(user);});
          popover.footerButtons.prepend(skip);
          if(step.click&&!missing){
            const note=document.createElement('div');note.className='driver-popover-instruction';
            note.style.cssText='margin-top:12px;background:#f0f4fb;border-radius:6px;padding:8px 10px;display:flex;gap:8px;align-items:center;';
            note.textContent='Klik bagian yang disorot untuk melanjutkan.';
            const dot=document.createElement('span');dot.className='animate-pulse';dot.style.cssText='margin-left:auto;flex:none;width:7px;height:7px;border-radius:50%;background:#f59e0b';note.appendChild(dot);popover.description.appendChild(note);
          }
        },
      });
      
      tour.highlight({
        element: anchor ?? undefined,
        popover: {
          title: missing
            ? 'Target tutorial belum tersedia'
            : step.title,
          description: missing
            ? `Langkah ${index + 1} (${step.title}) belum dapat ditampilkan. Coba lagi atau kembali. Materi ini tidak dilewati otomatis.`
            : step.description,
          side: anchor?.closest('nav') ? 'right' : 'bottom',
          align: 'start',
          showButtons: ['previous', 'next', 'close'],
          disableButtons: [
            ...(index === 0 ? ['previous' as const] : []),
            ...(requiresClick ? ['next' as const] : []),
          ],
          nextBtnText: missing
            ? 'Coba lagi'
            : index === steps.length - 1
              ? 'Selesai'
              : 'Selanjutnya',
          prevBtnText: 'Kembali',
          onNextClick: advanceFromButton,
          onPrevClick: back,
          onCloseClick: () => finishTour(user),
        },
      });

      if(anchor&&step.click&&!missing){
        const handle=(event:MouseEvent)=>{if(!disposed&&event.isTrusted&&event.target instanceof Node&&anchor.contains(event.target))next();};
        // Role=button elements handle Enter/Space themselves, without a native click.
        const key=(event:KeyboardEvent)=>{if(!disposed&&event.isTrusted&&event.target===anchor&&!anchor.matches('button,a,input')&&anchor.getAttribute('role')==='button'&&(event.key==='Enter'||event.key===' '))next();};
        document.addEventListener('click',handle,true);document.addEventListener('keydown',key,true);
        detach=()=>{document.removeEventListener('click',handle,true);document.removeEventListener('keydown',key,true);};
      }
    };
    void (async()=>{
      const anchor=await awaitTarget(step,()=>disposed);
      if(!disposed)render(anchor,Boolean(step.targets&&!anchor));
    })();
    return()=>{disposed=true;window.clearTimeout(timer);detach?.();tour?.destroy();};
  },[ready,replaying,index,step,steps.length,retry,user,restart]);

  // A separate query cache and a local realtime context, never the real app's cache.
  if(!ready)return null;
  return <QueryClientProvider client={client}>
    <UiFeedbackProvider>
    <RealtimeSyncContext.Provider value={{badges:emptyBadges,counts:emptyCounts,syncVersion:'training',markTabSeen:async()=>undefined,triggerSyncNow:async()=>{await client.invalidateQueries();}}}>
      {children({tab,onSelectTab:setTab,onExit:exit})}
      {replaying&&<div className="fixed inset-0 z-[10000] grid place-items-center bg-slate-900/55 p-4" role="status"><div className="max-w-sm rounded-2xl bg-white p-5 text-sm text-slate-700 shadow-xl">{replayError?<><p>Langkah sebelumnya belum dapat dipulihkan. Data operasional tidak berubah.</p><div className="mt-4 flex justify-end gap-3"><button className="rounded-lg border px-3 py-2" onClick={exit}>Keluar</button><button className="rounded-lg bg-[#245EDF] px-3 py-2 text-white" onClick={()=>restart(replayTo)}>Coba lagi</button><button className="rounded-lg border px-3 py-2" onClick={()=>restart(0)}>Ulang dari awal</button></div></>:<p>Memulihkan langkah tutorial sebelumnya…</p>}</div></div>}
    </RealtimeSyncContext.Provider>
    </UiFeedbackProvider>
  </QueryClientProvider>;
}

export default function OnboardingSandbox({user,children}:Props){
  const [run,setRun]=useState({epoch:0,to:0});
  // Only created when onboarding is opened; no replica markup or persistent training data.
  const [restart]=useState(()=> (index:number)=>{
    window.history.replaceState(null,'',onboardingPath(user.peran));notifyUrlChange();
    setRun(r=>({epoch:r.epoch+1,to:index}));
  });
  useLayoutEffect(()=>{window.history.replaceState(null,'',onboardingPath(user.peran));notifyUrlChange();},[user.peran]);
  return <TrainingSession key={run.epoch} user={user} children={children} replayTo={run.to} restart={restart}/>;
}
