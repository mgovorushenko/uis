import React, {Fragment} from 'react';
import {
 CallActive20, CallLineFirst20, CallLineSecond20, CallLineThird20, MathPlus16, PieChart20,
 User20, UserFirst20, UserSecond20, UserThird20,
} from '@comagic/ui/lib/icons/comagic/index.js';

const people = [UserFirst20, UserSecond20, UserThird20];
const calls = [CallLineFirst20, CallLineSecond20, CallLineThird20];
const exampleShares = [50, 25, 25];

function Line({arrow = true, dashed = false}) {
 return <span className="dialing-line" data-arrow={arrow} data-dashed={dashed}/>;
}

export default function DialingPreview({mode}) {
 const priority = mode==='По приоритету';
 const simultaneous = mode==='Одновременно всем'||mode==='Одновременно на все';
 const queue = mode==='По очереди';
 const balanced = mode==='Равномерно';
 const percentage = mode==='По процентам';
 const fan = mode==='Веерный обзвон';

 return (
  <div className="dialing-preview" aria-hidden="true">
   {(queue||percentage) ? (
    <div className={`dialing-pairs${queue?' dialing-pairs-queue':''}`}>
     {people.map((Person,index)=>{
      const Call = calls[index];
      return <div className="dialing-pair" key={index}>
      {queue
       ? <Call/>
       : <span className="dialing-percentage">{exampleShares[index]}%</span>}
      <Line/>
      <Person/>
     </div>;
     })}
    </div>
   ) : (
    <div className={`dialing-sequence${priority?' dialing-sequence-priority':''}${balanced?' dialing-sequence-balanced':''}`}>
     <CallActive20/>
     {balanced&&<div className="dialing-balance">
      <Line arrow={false}/>
      <PieChart20/>
      <Line/>
     </div>}
     {!balanced&&<Line/>}
     {simultaneous
      ? <div className="dialing-recipients">{Array.from({length:5},(_,index)=><User20 key={index}/>)}</div>
      : priority
       ? people.map((Person,index)=><Fragment key={index}>
        {index>0&&<Line dashed/>}
        <Person/>
       </Fragment>)
       : <div className={`dialing-recipients${fan?' dialing-recipients-fan':''}`}>
        {people.map((Person,index)=><Fragment key={index}>
         {fan&&index>0&&<MathPlus16/>}
         <Person/>
        </Fragment>)}
       </div>}
    </div>
   )}
  </div>
 );
}
