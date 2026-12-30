importScripts('sql-wasm.js','engine.js')
onmessage=async({data:{d,sql,q}})=>{
 let db
 try{
  db=database(await initSqlJs(),d)
  db.run('pragma query_only=on')
  let expected=run(db,q.solution),result=run(db,sql)
  const cols=q.required||expected.columns
  const rows=r=>r.values.map(v=>JSON.stringify(v.map(x=>typeof x=='number'?+x.toFixed(6):x)))
  const a=rows(result),b=rows(expected),issue=cols.findIndex((x,i)=>x.toLowerCase()!==result.columns[i]?.toLowerCase())
  let message=''
  if(result.columns.length!==cols.length)message='Expected '+cols.length+' columns in this order: '+cols.join(', ')+'.'
  else if(issue!==-1)message='Column '+(issue+1)+' should be “'+cols[issue]+'”. You returned “'+result.columns[issue]+'”. Check the alias and column order.'
  else if(a.length!==b.length)message='Expected '+b.length+' rows and received '+a.length+'. Check filtering and duplicate rows.'
  else if(JSON.stringify(a)!==JSON.stringify(b)){
   if(JSON.stringify(a.sort())!==JSON.stringify(b.sort()))message='The row count matches. Check values, repeated rows and NULL handling.'
   else if(q.ordered)message='Values match. Sort the rows in the order requested.'
  }
  if(!message&&q.source_name==='sql-string-null-quiz.html'&&cols.length===1&&cols[0]==='clean_nickname'){
   const variant=JSON.parse(JSON.stringify(d))
   variant.tables[0].rows[0][3]='   Learner One  '
   variant.tables[0].rows[1][3]='   '
   const other=database(await initSqlJs(),variant)
   try{
    other.run('pragma query_only=on')
    if(JSON.stringify(rows(run(other,q.solution)).sort())!==JSON.stringify(rows(run(other,sql)).sort()))message='Try a general solution. Check whitespace-only values and spaces within a nickname.'
   }finally{other.close()}
  }
  if(!message&&cols.includes('project_count')&&cols.includes('total_revenue')&&q.ordered){
   const variant=JSON.parse(JSON.stringify(d))
   variant.tables.find(t=>t.name==='projects').rows.push([991,2,'Retention',451000,'2024-02-15'],[992,3,'Analytics',355000,'2024-04-15'])
   const other=database(await initSqlJs(),variant)
   try{
    other.run('pragma query_only=on')
    if(JSON.stringify(rows(run(other,q.solution)))!==JSON.stringify(rows(run(other,sql))))message='Check grouping and descending revenue order when several employees have multiple projects.'
   }finally{other.close()}
  }
  postMessage({result,pass:!message,message,count:b.length,cols})
 }catch(e){postMessage({error:e.message})}finally{db?.close()}
}
