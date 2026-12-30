function database(SQL,d){
 let db=new SQL.Database()
 if(d.seed)db.run(d.seed);else for(let t of d.tables){
 db.run(t.create_sql)
 for(let row of t.rows) db.run('insert into '+t.name+' values('+t.columns.map(()=>'?')+')',row)
 }
 db.create_function('preleft',(s,n)=>s?.slice(0,n)??null)
 db.create_function('substring_index',(s,d,n)=>s==null?null:(n<0?s.split(d).slice(n):s.split(d).slice(0,n)).join(d))
 db.create_function('locate',(x,s)=>s==null?null:s.indexOf(x)+1)
 db.create_function('char_length',s=>s?.length??null)
 db.create_function('date_format',(s,f)=>f==='%W'?new Date(s+'T00:00:00Z').toLocaleString('en-US',{weekday:'long',timeZone:'UTC'}):s.slice(0,7))
 return db
}
function run(db,sql){
 let s=db.prepare(sql.replace(/\bLEFT\s*\(/gi,'preleft(')),values=[]
 try{while(s.step()){values.push(s.get());if(values.length>5000)throw Error('Over 5,000 rows. Narrow your query.')}
 return {columns:s.getColumnNames(),values}}finally{s.free()}
}
