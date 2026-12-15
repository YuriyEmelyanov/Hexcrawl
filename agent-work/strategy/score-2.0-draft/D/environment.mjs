import {automaticCrowsEnvironment as traits} from './src/crowsEnvironment.ts'
const inputs=[['open_plains',1,false],['snow_mountains',3,false],['semi_desert',1,false],['swamp_forest',1,false],['hilly_woodland',2,true]]
console.log(JSON.stringify(inputs.map(args=>[...args,traits(...args).sort()]),null,2))
