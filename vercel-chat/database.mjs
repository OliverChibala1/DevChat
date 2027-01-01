// The shared application uses prepared statements and atomic batches.
// A single libSQL batch is one transaction, including mixed writes and reads.
export function database(client){
 return {
   prepare(sql){
     return {bind(...args){
       const query={sql,args};
       return {query,
         async first(){return (await client.execute(query)).rows[0]??null},
         async all(){return {results:(await client.execute(query)).rows}},
         async run(){return client.execute(query)}
       };
     }};
   },
   async batch(statements){
     return client.batch(statements.map(s=>s.query),'write');
   }
 };
}
